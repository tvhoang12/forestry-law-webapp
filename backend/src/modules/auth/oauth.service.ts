import { Injectable, BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import { UserService } from '../user/user.service';

@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);

  private readonly googleClientId = process.env.GOOGLE_CLIENT_ID || '';
  private readonly googleClientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
  private readonly googleCallbackUrl =
    process.env.GOOGLE_CALLBACK_URL || 'http://localhost:8080/api/auth/google/callback';

  private readonly githubClientId = process.env.GITHUB_CLIENT_ID || '';
  private readonly githubClientSecret = process.env.GITHUB_CLIENT_SECRET || '';
  private readonly githubCallbackUrl =
    process.env.GITHUB_CALLBACK_URL || 'http://localhost:8080/api/auth/github/callback';

  private readonly frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/$/, '');

  constructor(private readonly userService: UserService) {}

  getFrontendBaseUrl(): string {
    return this.frontendUrl;
  }

  isGoogleConfigured(): boolean {
    return Boolean(this.googleClientId && this.googleClientSecret);
  }

  isGithubConfigured(): boolean {
    return Boolean(this.githubClientId && this.githubClientSecret);
  }

  getGoogleAuthUrl(state = 'forestry_oauth_google'): string {
    if (!this.googleClientId) {
      throw new BadRequestException(
        'Google OAuth chưa được cấu hình. Vui lòng thiết lập GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trong file .env.',
      );
    }

    const params = new URLSearchParams({
      client_id: this.googleClientId,
      redirect_uri: this.googleCallbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'offline',
      prompt: 'select_account',
      state,
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async handleGoogleCallback(code: string): Promise<{ user: any; token: string }> {
    if (!this.googleClientId || !this.googleClientSecret) {
      throw new BadRequestException('Chưa cấu hình GOOGLE_CLIENT_ID hoặc GOOGLE_CLIENT_SECRET.');
    }

    // 1. Exchange code for access_token
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code,
        client_id: this.googleClientId,
        client_secret: this.googleClientSecret,
        redirect_uri: this.googleCallbackUrl,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      this.logger.error(`Google token exchange failed: ${errText}`);
      throw new BadRequestException('Không thể xác thực mã truy cập từ Google.');
    }

    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;

    // 2. Fetch user profile from Google
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!profileRes.ok) {
      const errText = await profileRes.text();
      this.logger.error(`Google userinfo fetch failed: ${errText}`);
      throw new BadRequestException('Không thể lấy thông tin tài khoản từ Google.');
    }

    const profile = await profileRes.json();
    const { sub, email, given_name, family_name, name, picture } = profile;

    if (!email) {
      throw new BadRequestException('Tài khoản Google không trả về email hợp lệ.');
    }

    // 3. Find or Create User in database
    const user = await this.userService.findOrCreateOAuthUser({
      provider: 'google',
      providerId: sub,
      email,
      firstName: given_name || (name ? name.split(' ')[0] : 'Google'),
      lastName: family_name || (name && name.includes(' ') ? name.substring(name.indexOf(' ') + 1) : 'User'),
      avatarUrl: picture || '',
    });

    const token = this.userService.generateUserToken(user);
    return { user, token };
  }

  getGithubAuthUrl(state = 'forestry_oauth_github'): string {
    if (!this.githubClientId) {
      throw new BadRequestException(
        'GitHub OAuth chưa được cấu hình. Vui lòng thiết lập GITHUB_CLIENT_ID và GITHUB_CLIENT_SECRET trong file .env.',
      );
    }

    const params = new URLSearchParams({
      client_id: this.githubClientId,
      redirect_uri: this.githubCallbackUrl,
      scope: 'read:user user:email',
      state,
    });

    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async handleGithubCallback(code: string): Promise<{ user: any; token: string }> {
    if (!this.githubClientId || !this.githubClientSecret) {
      throw new BadRequestException('Chưa cấu hình GITHUB_CLIENT_ID hoặc GITHUB_CLIENT_SECRET.');
    }

    // 1. Exchange code for access_token
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: this.githubClientId,
        client_secret: this.githubClientSecret,
        code,
        redirect_uri: this.githubCallbackUrl,
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      this.logger.error(`GitHub token exchange failed: ${errText}`);
      throw new BadRequestException('Không thể xác thực mã truy cập từ GitHub.');
    }

    const tokenData = await tokenRes.json();
    if (tokenData.error) {
      this.logger.error(`GitHub OAuth error: ${tokenData.error_description || tokenData.error}`);
      throw new BadRequestException(tokenData.error_description || 'Xác thực GitHub thất bại.');
    }

    const accessToken = tokenData.access_token;

    // 2. Fetch basic profile from GitHub
    const profileRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'User-Agent': 'ForestryLaw-Webapp',
      },
    });

    if (!profileRes.ok) {
      const errText = await profileRes.text();
      this.logger.error(`GitHub user profile fetch failed: ${errText}`);
      throw new BadRequestException('Không thể lấy thông tin tài khoản từ GitHub.');
    }

    const profile = await profileRes.json();
    let email = profile.email;

    // 3. If email is private/null, fetch from /user/emails
    if (!email) {
      try {
        const emailsRes = await fetch('https://api.github.com/user/emails', {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'User-Agent': 'ForestryLaw-Webapp',
          },
        });
        if (emailsRes.ok) {
          const emails = await emailsRes.json();
          if (Array.isArray(emails) && emails.length > 0) {
            const primary = emails.find((e: any) => e.primary && e.verified) || emails[0];
            email = primary?.email;
          }
        }
      } catch (err: any) {
        this.logger.warn(`Could not fetch GitHub private emails: ${err.message}`);
      }
    }

    if (!email) {
      email = `${profile.login}@users.noreply.github.com`;
    }

    const displayName = profile.name || profile.login;
    const nameParts = displayName.trim().split(' ');
    const firstName = nameParts[0] || profile.login;
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'GitHub';

    // 4. Find or Create User in database
    const user = await this.userService.findOrCreateOAuthUser({
      provider: 'github',
      providerId: String(profile.id),
      email,
      firstName,
      lastName,
      avatarUrl: profile.avatar_url || '',
    });

    const token = this.userService.generateUserToken(user);
    return { user, token };
  }

  buildFrontendRedirectUrl(token: string, user: any): string {
    const safeUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      avatarUrl: user.avatarUrl,
      authProvider: user.authProvider,
    };
    const params = new URLSearchParams({
      token,
      user: JSON.stringify(safeUser),
    });
    return `${this.frontendUrl}/auth/callback?${params.toString()}`;
  }

  buildFrontendErrorUrl(errorMessage: string): string {
    const params = new URLSearchParams({
      error: errorMessage,
    });
    return `${this.frontendUrl}/auth/callback?${params.toString()}`;
  }
}
