import { Controller, Post, Get, Body, Query, Req, Res, HttpCode, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { OAuthService, OAuthProvider, OAUTH_STATE_COOKIE, OAUTH_STATE_TTL_MS } from './oauth.service';
import { SignupDto } from './dto/signup.dto';
import { SigninDto } from './dto/signin.dto';
import { parseCookies } from '../../common/utils/cookie.util';

const AUTH_COOKIE = 'fl_jwt';
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 24 * 60 * 60 * 1000,
  path: '/',
};
/** Thuộc tính chung của cookie HttpOnly do controller này đặt (SameSite=Lax vẫn gửi kèm khi
 *  nhà cung cấp OAuth chuyển hướng trình duyệt về callback bằng GET). */
const baseCookie = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};
const PROVIDER_LABEL: Record<OAuthProvider, string> = { google: 'Google', github: 'GitHub' };

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly oauthService: OAuthService,
  ) {}

  @Post('signup')
  @ApiOperation({ summary: 'User signup' })
  @ApiResponse({ status: 201, description: 'Signup successful' })
  signup(@Body() dto: SignupDto) {
    return this.authService.signup(dto);
  }

  @Post('signin')
  @ApiOperation({ summary: 'User signin' })
  @ApiResponse({ status: 200, description: 'Signin successful' })
  async signin(@Body() dto: SigninDto, @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.signin(dto);
    if (result?.token) {
      response.header(
        'Set-Cookie',
        `${AUTH_COOKIE}=${encodeURIComponent(result.token)}; Max-Age=${cookieOptions.maxAge / 1000}; Path=/; HttpOnly; SameSite=Lax${cookieOptions.secure ? '; Secure' : ''}`,
      );
    }
    return result;
  }

  @Post('signout')
  @ApiOperation({ summary: 'User signout' })
  @ApiResponse({ status: 200, description: 'Signout successful' })
  signout(@Res({ passthrough: true }) response: Response) {
    response.header(
      'Set-Cookie',
      `${AUTH_COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`,
    );
    return this.authService.signout();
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
  @ApiOperation({
    summary: 'Đổi cookie phiên HttpOnly lấy token và thông tin người dùng',
    description:
      'Trang /auth/callback gọi endpoint này sau đăng nhập OAuth. Token chỉ trả trong body của response, không bao giờ đi qua URL.',
  })
  @ApiResponse({ status: 200, description: '{ token, user }' })
  @ApiResponse({ status: 401, description: 'Không có cookie phiên hoặc phiên không hợp lệ' })
  session(@Req() req: Request) {
    return this.oauthService.getSessionFromToken(parseCookies(req.headers.cookie)[AUTH_COOKIE]);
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
   * Bắt đầu đăng nhập OAuth: sinh `state` ngẫu nhiên, giữ trong cookie HttpOnly của trình duyệt
   * này (sống OAUTH_STATE_TTL_MS), rồi chuyển hướng sang nhà cung cấp.
   */
  private startOAuth(provider: OAuthProvider, res: Response) {
    try {
      const { state, cookieValue } = this.oauthService.createState(provider);
      const url =
        provider === 'google' ? this.oauthService.getGoogleAuthUrl(state) : this.oauthService.getGithubAuthUrl(state);
      res.cookie(OAUTH_STATE_COOKIE, cookieValue, { ...baseCookie, maxAge: OAUTH_STATE_TTL_MS });
      return res.redirect(url);
    } catch (err: any) {
      return res.redirect(
        this.oauthService.buildFrontendErrorUrl(err.message || `Cấu hình đăng nhập ${PROVIDER_LABEL[provider]} bị lỗi.`),
      );
    }
  }

  /**
   * Callback OAuth: kiểm tra `state` khớp cookie trước mọi bước khác (cookie bị xóa ngay, mỗi
   * `state` chỉ dùng một lần), đổi `code` lấy tài khoản, đặt cookie phiên HttpOnly rồi chuyển về
   * /auth/callback của frontend mà KHÔNG kèm token trên URL.
   */
  private async finishOAuth(
    provider: OAuthProvider,
    query: { code?: string; state?: string; error?: string },
    req: Request,
    res: Response,
  ) {
    const label = PROVIDER_LABEL[provider];
    const stateCookie = parseCookies(req.headers.cookie)[OAUTH_STATE_COOKIE];
    res.clearCookie(OAUTH_STATE_COOKIE, baseCookie);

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
      res.cookie(AUTH_COOKIE, token, { ...baseCookie, maxAge: cookieOptions.maxAge });
      return res.redirect(this.oauthService.buildFrontendSuccessUrl());
    } catch (err: any) {
      return res.redirect(
        this.oauthService.buildFrontendErrorUrl(err.message || `Đăng nhập bằng ${label} thất bại. Vui lòng thử lại.`),
      );
    }
  }
}
