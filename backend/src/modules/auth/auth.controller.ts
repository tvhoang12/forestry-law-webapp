import { Controller, Post, Get, Body, Query, Req, Res, HttpCode, HttpStatus, UseInterceptors } from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBearerAuth, ApiCookieAuth } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { OAuthService, OAuthProvider, OAUTH_STATE_COOKIE, OAUTH_STATE_TTL_MS } from './oauth.service';
import { SigninDto } from './dto/signin.dto';
import {
  clearAuthCookie,
  oauthStateCookieOptions,
  parseCookies,
  setAuthCookie,
} from '../../common/utils/cookie.util';
import { extractSessionToken } from '../../common/security/session-token.util';
import { getClientIp } from '../../common/security/client-ip.util';
import { RetryAfterInterceptor } from '../../common/interceptors/retry-after.interceptor';

const PROVIDER_LABEL: Record<OAuthProvider, string> = { google: 'Google', github: 'GitHub' };

/**
 * Không có POST /api/auth/signup: tài khoản công khai chỉ tạo qua OTP
 * (POST /api/user/register/send-code rồi /api/user/register/verify).
 */
@ApiTags('Auth')
@Controller('auth')
@UseInterceptors(RetryAfterInterceptor)
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly oauthService: OAuthService,
  ) {}

  @Post('signin')
  @ApiOperation({
    summary: 'User signin',
    description:
      'Như POST /api/user/login: đặt cookie HttpOnly fl_jwt (SameSite=Strict) và trả { message, token, user }.',
  })
  @ApiResponse({ status: 201, description: 'Signin successful; header Set-Cookie: fl_jwt=...' })
  @ApiResponse({ status: 400, description: 'code LOGIN_INVALID_CREDENTIALS (chung cho không có tài khoản, sai mật khẩu, tài khoản chỉ dùng OAuth)' })
  @ApiResponse({
    status: 429,
    description:
      'code LOGIN_RATE_LIMITED: quá 5 lần sai cho (tài khoản, IP) hoặc 20 lần sai cho IP trong 15 phút; kèm retryAfterSeconds và header Retry-After',
  })
  async signin(@Body() dto: SigninDto, @Req() req: Request, @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.signin(dto, getClientIp(req));
    setAuthCookie(response, result.token);
    return result;
  }

  @Post('signout')
  @ApiOperation({
    summary: 'User signout (thu hồi JWT phiên, xóa cookie fl_jwt)',
    description:
      'Thu hồi JWT trong cookie fl_jwt và header Authorization: Bearer (nếu có): token đó không dùng lại được dù chưa hết hạn. Không có token hoặc token đã hết hạn vẫn trả 201.',
  })
  @ApiResponse({ status: 201, description: 'Signout successful; header Set-Cookie xóa fl_jwt' })
  @ApiResponse({ status: 500, description: 'code DB_UNAVAILABLE: không ghi được thu hồi, cookie chưa bị xóa' })
  async signout(@Req() req: Request, @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.signout(req.headers);
    clearAuthCookie(response);
    return result;
  }

  @Get('providers')
  @ApiOperation({ summary: 'Check available OAuth providers' })
  getProviders() {
    return {
      google: this.oauthService.isGoogleConfigured(),
      github: this.oauthService.isGithubConfigured(),
    };
  }

  @Post('session')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiCookieAuth('fl_jwt')
  @ApiOperation({
    summary: 'Thông tin phiên đăng nhập hiện tại (không trả token)',
    description:
      'Đọc JWT từ cookie HttpOnly fl_jwt hoặc header Authorization: Bearer. Frontend gọi khi tải trang để khôi phục phiên và sau đăng nhập OAuth. Dùng được cho đăng nhập thường, OAuth và quản trị viên. Body không bao giờ chứa token.',
  })
  @ApiResponse({
    status: 200,
    description:
      '{ user: { id, username, email, role, firstName, lastName, phoneNumber, avatarUrl, gender, dateOfBirth, address, organization, citizenId, bio, authProvider } }',
  })
  @ApiResponse({
    status: 401,
    description: 'code AUTH_REQUIRED (không có phiên), AUTH_SESSION_INVALID (token sai/hết hạn) hoặc AUTH_ACCOUNT_NOT_FOUND',
  })
  session(@Req() req: Request) {
    return this.authService.getSession(extractSessionToken(req.headers));
  }

  @Get('google')
  @ApiOperation({ summary: 'Initiate Google OAuth 2.0 login redirect' })
  googleAuth(@Res() res: Response) {
    return this.startOAuth('google', res);
  }

  @Get('google/callback')
  @ApiOperation({ summary: 'Handle Google OAuth 2.0 authorization callback' })
  @ApiQuery({ name: 'code', required: false })
  @ApiQuery({ name: 'state', required: false })
  @ApiQuery({ name: 'error', required: false })
  googleCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.finishOAuth('google', { code, state, error }, req, res);
  }

  @Get('github')
  @ApiOperation({ summary: 'Initiate GitHub OAuth login redirect' })
  githubAuth(@Res() res: Response) {
    return this.startOAuth('github', res);
  }

  @Get('github/callback')
  @ApiOperation({ summary: 'Handle GitHub OAuth authorization callback' })
  @ApiQuery({ name: 'code', required: false })
  @ApiQuery({ name: 'state', required: false })
  @ApiQuery({ name: 'error', required: false })
  githubCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.finishOAuth('github', { code, state, error }, req, res);
  }

  /**
   * Bắt đầu đăng nhập OAuth: sinh `state` ngẫu nhiên, giữ trong cookie HttpOnly SameSite=Lax của trình
   * duyệt này (sống OAUTH_STATE_TTL_MS), rồi chuyển hướng sang nhà cung cấp.
   */
  private startOAuth(provider: OAuthProvider, res: Response) {
    try {
      const { state, cookieValue } = this.oauthService.createState(provider);
      const url =
        provider === 'google' ? this.oauthService.getGoogleAuthUrl(state) : this.oauthService.getGithubAuthUrl(state);
      res.cookie(OAUTH_STATE_COOKIE, cookieValue, oauthStateCookieOptions(OAUTH_STATE_TTL_MS));
      return res.redirect(url);
    } catch (err: any) {
      return res.redirect(
        this.oauthService.buildFrontendErrorUrl(err.message || `Cấu hình đăng nhập ${PROVIDER_LABEL[provider]} bị lỗi.`),
      );
    }
  }

  /**
   * Callback OAuth: kiểm tra `state` khớp cookie trước mọi bước khác (cookie bị xóa ngay, mỗi
   * `state` chỉ dùng một lần), đổi `code` lấy tài khoản, đặt cookie phiên HttpOnly fl_jwt rồi chuyển về
   * /auth/callback của frontend mà KHÔNG kèm token trên URL. Trang đó gọi POST /api/auth/session.
   */
  private async finishOAuth(
    provider: OAuthProvider,
    query: { code?: string; state?: string; error?: string },
    req: Request,
    res: Response,
  ) {
    const label = PROVIDER_LABEL[provider];
    const stateCookie = parseCookies(req.headers.cookie)[OAUTH_STATE_COOKIE];
    res.clearCookie(OAUTH_STATE_COOKIE, oauthStateCookieOptions());

    try {
      this.oauthService.verifyState(provider, query.state, stateCookie);
    } catch (err: any) {
      return res.redirect(this.oauthService.buildFrontendErrorUrl(err.message));
    }

    if (query.error || !query.code) {
      const msg = query.error ? `${label} từ chối quyền truy cập: ${query.error}` : `Mã xác thực ${label} không hợp lệ.`;
      return res.redirect(this.oauthService.buildFrontendErrorUrl(msg));
    }

    try {
      const { token } =
        provider === 'google'
          ? await this.oauthService.handleGoogleCallback(query.code)
          : await this.oauthService.handleGithubCallback(query.code);
      setAuthCookie(res, token);
      return res.redirect(this.oauthService.buildFrontendSuccessUrl());
    } catch (err: any) {
      return res.redirect(
        this.oauthService.buildFrontendErrorUrl(err.message || `Đăng nhập bằng ${label} thất bại. Vui lòng thử lại.`),
      );
    }
  }
}
