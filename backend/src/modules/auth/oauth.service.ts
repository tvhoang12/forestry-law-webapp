import { Injectable, BadRequestException, UnauthorizedException, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { UserService } from '../user/user.service';
import { jwtSecret } from '../../core/database/database.provider';
import { readRequiredEnv, stripTrailingSlash } from '../../common/utils/env.util';

export type OAuthProvider = 'google' | 'github';

/** Cookie HttpOnly giữ `state` của lượt đăng nhập OAuth đang chờ callback. */
export const OAUTH_STATE_COOKIE = 'fl_oauth_state';
/** Lượt đăng nhập OAuth phải quay về callback trong thời gian này. */
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

const GOOGLE_ENV = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_CALLBACK_URL'] as const;
const GITHUB_ENV = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'GITHUB_CALLBACK_URL'] as const;

const PROVIDER_LABEL: Record<OAuthProvider, string> = { google: 'Google', github: 'GitHub' };

function hasAllEnv(names: readonly string[]): boolean {
  return names.every((name) => Boolean(process.env[name]?.trim()));
}

/**
 * Đăng nhập OAuth 2.0 (Google, GitHub).
 *
 * - `state` ngẫu nhiên cho mỗi lượt đăng nhập, lưu trong cookie HttpOnly của trình duyệt đã bắt đầu
 *   đăng nhập, và callback phải trả về đúng giá trị đó (RFC 6749 mục 10.12, chống CSRF đăng nhập).
 * - JWT không bao giờ nằm trên URL: callback đặt cookie HttpOnly `fl_jwt`, frontend đổi cookie đó
 *   lấy token qua POST /api/auth/session.
 * - Chỉ nhận email đã được nhà cung cấp xác minh, vì tài khoản được liên kết theo email.
 * - Cấu hình đọc từ biến môi trường lúc dùng; thiếu biến nào thì báo lỗi nêu tên biến đó.
 */
@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);

  constructor(private readonly userService: UserService) {}

  getFrontendBaseUrl(): string {
    return stripTrailingSlash(readRequiredEnv(['FRONTEND_URL'] as const, 'Chuyển hướng sau đăng nhập').FRONTEND_URL);
  }

  isGoogleConfigured(): boolean {
    return hasAllEnv(GOOGLE_ENV);
  }

  isGithubConfigured(): boolean {
    return hasAllEnv(GITHUB_ENV);
  }

  // ------------------------------------------------------------------ state

  /** Sinh `state` mới cho một lượt đăng nhập và giá trị cookie gắn với nhà cung cấp. */
  createState(provider: OAuthProvider): { state: string; cookieValue: string } {
    const state = crypto.randomBytes(32).toString('base64url');
    return { state, cookieValue: `${provider}.${state}` };
  }

  /**
   * Kiểm tra `state` callback nhận về khớp với cookie của trình duyệt đã bắt đầu đăng nhập
   * và đúng nhà cung cấp. Không khớp thì ném lỗi, callback dừng trước khi đổi `code` lấy token.
   */
  verifyState(provider: OAuthProvider, returnedState: string | undefined, cookieValue: string | undefined): void {
    const invalid = new UnauthorizedException(
      `Phiên đăng nhập ${PROVIDER_LABEL[provider]} không hợp lệ hoặc đã hết hạn. Vui lòng bắt đầu đăng nhập lại từ trang của chúng tôi.`,
    );
    if (!returnedState || !cookieValue) throw invalid;
    const expected = Buffer.from(`${provider}.${returnedState}`);
    const actual = Buffer.from(cookieValue);
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) throw invalid;
  }

  // ------------------------------------------------------------------ Google

  getGoogleAuthUrl(state: string): string {
    const config = readRequiredEnv(GOOGLE_ENV, 'Đăng nhập Google');
    const params = new URLSearchParams({
      client_id: config.GOOGLE_CLIENT_ID,
      redirect_uri: config.GOOGLE_CALLBACK_URL,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'offline',
      prompt: 'select_account',
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async handleGoogleCallback(code: string): Promise<{ user: any; token: string }> {
    const config = readRequiredEnv(GOOGLE_ENV, 'Đăng nhập Google');

    // 1. Đổi code lấy access_token
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.GOOGLE_CLIENT_ID,
        client_secret: config.GOOGLE_CLIENT_SECRET,
        redirect_uri: config.GOOGLE_CALLBACK_URL,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) {
      this.logger.error(`Google token exchange failed: ${await tokenRes.text()}`);
      throw new BadRequestException('Không thể xác thực mã truy cập từ Google.');
    }
    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      throw new BadRequestException('Google không trả về access_token.');
    }

    // 2. Lấy hồ sơ người dùng
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!profileRes.ok) {
      this.logger.error(`Google userinfo fetch failed: ${await profileRes.text()}`);
      throw new BadRequestException('Không thể lấy thông tin tài khoản từ Google.');
    }
    const profile = await profileRes.json();
    const { sub, email, email_verified, given_name, family_name, name, picture } = profile;

    if (!sub || !email) {
      throw new BadRequestException('Tài khoản Google không trả về định danh hoặc email hợp lệ.');
    }
    // Tài khoản được liên kết theo email, nên chỉ nhận email Google đã xác minh.
    if (email_verified !== true) {
      throw new BadRequestException('Email của tài khoản Google chưa được xác minh.');
    }

    // 3. Tìm hoặc tạo người dùng
    const user = await this.userService.findOrCreateOAuthUser({
      provider: 'google',
      providerId: String(sub),
      email,
      firstName: given_name || (name ? name.split(' ')[0] : 'Google'),
      lastName: family_name || (name && name.includes(' ') ? name.substring(name.indexOf(' ') + 1) : 'User'),
      avatarUrl: picture || '',
    });

    const token = this.userService.generateUserToken(user);
    return { user, token };
  }

  // ------------------------------------------------------------------ GitHub

  getGithubAuthUrl(state: string): string {
    const config = readRequiredEnv(GITHUB_ENV, 'Đăng nhập GitHub');
    const params = new URLSearchParams({
      client_id: config.GITHUB_CLIENT_ID,
      redirect_uri: config.GITHUB_CALLBACK_URL,
      scope: 'read:user user:email',
      state,
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async handleGithubCallback(code: string): Promise<{ user: any; token: string }> {
    const config = readRequiredEnv(GITHUB_ENV, 'Đăng nhập GitHub');
    const githubHeaders = (accessToken: string) => ({
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': 'ForestryLaw-Webapp',
      Accept: 'application/vnd.github+json',
    });

    // 1. Đổi code lấy access_token
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: config.GITHUB_CLIENT_ID,
        client_secret: config.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: config.GITHUB_CALLBACK_URL,
      }),
    });
    if (!tokenRes.ok) {
      this.logger.error(`GitHub token exchange failed: ${await tokenRes.text()}`);
      throw new BadRequestException('Không thể xác thực mã truy cập từ GitHub.');
    }
    const tokenData = await tokenRes.json();
    if (tokenData.error || !tokenData.access_token) {
      this.logger.error(`GitHub OAuth error: ${tokenData.error_description || tokenData.error || 'missing access_token'}`);
      throw new BadRequestException(tokenData.error_description || 'Xác thực GitHub thất bại.');
    }
    const accessToken = tokenData.access_token;

    // 2. Hồ sơ cơ bản
    const profileRes = await fetch('https://api.github.com/user', { headers: githubHeaders(accessToken) });
    if (!profileRes.ok) {
      this.logger.error(`GitHub user profile fetch failed: ${await profileRes.text()}`);
      throw new BadRequestException('Không thể lấy thông tin tài khoản từ GitHub.');
    }
    const profile = await profileRes.json();
    if (!profile?.id || !profile?.login) {
      throw new BadRequestException('GitHub không trả về định danh tài khoản hợp lệ.');
    }

    // 3. Email: chỉ dùng email chính (primary) đã xác minh trong /user/emails.
    //    Không dùng email công khai trên hồ sơ hay email noreply thay thế, vì tài khoản
    //    được liên kết theo email.
    const emailsRes = await fetch('https://api.github.com/user/emails', { headers: githubHeaders(accessToken) });
    if (!emailsRes.ok) {
      this.logger.error(`GitHub emails fetch failed: ${await emailsRes.text()}`);
      throw new BadRequestException('Không thể đọc danh sách email của tài khoản GitHub.');
    }
    const emails = await emailsRes.json();
    const primary = Array.isArray(emails) ? emails.find((e: any) => e?.primary === true && e?.verified === true) : null;
    if (!primary?.email) {
      throw new BadRequestException('Tài khoản GitHub chưa có email chính đã xác minh.');
    }

    const displayName = String(profile.name || profile.login).trim();
    const nameParts = displayName.split(/\s+/);
    const firstName = nameParts[0] || profile.login;
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'GitHub';

    // 4. Tìm hoặc tạo người dùng
    const user = await this.userService.findOrCreateOAuthUser({
      provider: 'github',
      providerId: String(profile.id),
      email: primary.email,
      firstName,
      lastName,
      avatarUrl: profile.avatar_url || '',
    });

    const token = this.userService.generateUserToken(user);
    return { user, token };
  }

  // ------------------------------------------------------------------ phiên sau đăng nhập

  /**
   * Đổi JWT trong cookie HttpOnly lấy token và thông tin người dùng (gọi từ trang /auth/callback
   * sau OAuth). Token chỉ đi trong body của response cùng origin, không đi qua URL.
   */
  async getSessionFromToken(token: string | undefined): Promise<{ token: string; user: any }> {
    if (!token) {
      throw new UnauthorizedException('Không có phiên đăng nhập.');
    }
    let decoded: any;
    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    }
    const userId = Number(decoded?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new UnauthorizedException('Thông tin phiên đăng nhập không hợp lệ.');
    }
    const user = await this.userService.getPublicUserById(userId);
    if (!user) {
      throw new UnauthorizedException('Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.');
    }
    return { token, user };
  }

  // ------------------------------------------------------------------ URL chuyển hướng về frontend

  /** Trang frontend nhận kết quả đăng nhập. URL không chứa token hay thông tin người dùng. */
  buildFrontendSuccessUrl(): string {
    return `${this.getFrontendBaseUrl()}/auth/callback`;
  }

  buildFrontendErrorUrl(errorMessage: string): string {
    const params = new URLSearchParams({ error: errorMessage });
    return `${this.getFrontendBaseUrl()}/auth/callback?${params.toString()}`;
  }
}
