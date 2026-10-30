import { Controller, Post, Get, Body, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { OAuthService } from './oauth.service';
import { SignupDto } from './dto/signup.dto';
import { SigninDto } from './dto/signin.dto';

const AUTH_COOKIE = 'fl_jwt';
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 24 * 60 * 60 * 1000,
  path: '/',
};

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

  @Get('google')
  @ApiOperation({ summary: 'Initiate Google OAuth 2.0 login redirect' })
  googleAuth(@Res() res: Response) {
    try {
      const url = this.oauthService.getGoogleAuthUrl();
      return res.redirect(url);
    } catch (err: any) {
      return res.redirect(this.oauthService.buildFrontendErrorUrl(err.message || 'Google OAuth config error'));
    }
  }

  @Get('google/callback')
  @ApiOperation({ summary: 'Handle Google OAuth 2.0 authorization callback' })
  @ApiQuery({ name: 'code', required: false })
  @ApiQuery({ name: 'error', required: false })
  async googleCallback(
    @Query('code') code: string,
    @Query('error') error: string,
    @Res() res: Response,
  ) {
    if (error || !code) {
      const msg = error ? `Google từ chối quyền truy cập: ${error}` : 'Mã xác thực Google không hợp lệ.';
      return res.redirect(this.oauthService.buildFrontendErrorUrl(msg));
    }

    try {
      const { user, token } = await this.oauthService.handleGoogleCallback(code);
      res.header(
        'Set-Cookie',
        `${AUTH_COOKIE}=${encodeURIComponent(token)}; Max-Age=${cookieOptions.maxAge / 1000}; Path=/; HttpOnly; SameSite=Lax${cookieOptions.secure ? '; Secure' : ''}`,
      );
      return res.redirect(this.oauthService.buildFrontendRedirectUrl(token, user));
    } catch (err: any) {
      return res.redirect(
        this.oauthService.buildFrontendErrorUrl(err.message || 'Đăng nhập bằng Google thất bại. Vui lòng thử lại.'),
      );
    }
  }

  @Get('github')
  @ApiOperation({ summary: 'Initiate GitHub OAuth login redirect' })
  githubAuth(@Res() res: Response) {
    try {
      const url = this.oauthService.getGithubAuthUrl();
      return res.redirect(url);
    } catch (err: any) {
      return res.redirect(this.oauthService.buildFrontendErrorUrl(err.message || 'GitHub OAuth config error'));
    }
  }

  @Get('github/callback')
  @ApiOperation({ summary: 'Handle GitHub OAuth authorization callback' })
  @ApiQuery({ name: 'code', required: false })
  @ApiQuery({ name: 'error', required: false })
  async githubCallback(
    @Query('code') code: string,
    @Query('error') error: string,
    @Res() res: Response,
  ) {
    if (error || !code) {
      const msg = error ? `GitHub từ chối quyền truy cập: ${error}` : 'Mã xác thực GitHub không hợp lệ.';
      return res.redirect(this.oauthService.buildFrontendErrorUrl(msg));
    }

    try {
      const { user, token } = await this.oauthService.handleGithubCallback(code);
      res.header(
        'Set-Cookie',
        `${AUTH_COOKIE}=${encodeURIComponent(token)}; Max-Age=${cookieOptions.maxAge / 1000}; Path=/; HttpOnly; SameSite=Lax${cookieOptions.secure ? '; Secure' : ''}`,
      );
      return res.redirect(this.oauthService.buildFrontendRedirectUrl(token, user));
    } catch (err: any) {
      return res.redirect(
        this.oauthService.buildFrontendErrorUrl(err.message || 'Đăng nhập bằng GitHub thất bại. Vui lòng thử lại.'),
      );
    }
  }
}
