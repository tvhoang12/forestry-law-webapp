import { Controller, Get, Post, Put, Delete, Body, Param, ParseIntPipe, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiCookieAuth } from '@nestjs/swagger';
import { UserService } from './user.service';
import { RegisterUserDto } from './dto/register-user.dto';
import { LoginUserDto } from './dto/login-user.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { VerifyCodeDto } from './dto/verify-code.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ResendCodeDto } from './dto/resend-code.dto';
import { AdminAuthGuard } from '../../common/guards/admin-auth.guard';
import { RetryAfterInterceptor } from '../../common/interceptors/retry-after.interceptor';
import { clearAuthCookie, setAuthCookie } from '../../common/utils/cookie.util';
import { getClientIp } from '../../common/security/client-ip.util';
import { revokeRequestSessions } from '../../common/security/session-token.util';

/**
 * Tài khoản công khai chỉ tạo qua OTP (register/send-code rồi register/verify). Không có
 * POST /api/user/register: tạo tài khoản không qua xác minh email đã bị bỏ (trả 404).
 * POST /api/user (tạo tài khoản bất kỳ) chỉ dành cho quản trị viên.
 */
@ApiTags('Users')
@Controller('user')
@UseInterceptors(RetryAfterInterceptor)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post('register/send-code')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Send registration verification OTP to email' })
  @ApiResponse({ status: 201, description: 'OTP sent to email' })
  @ApiResponse({ status: 400, description: 'Dữ liệu không hợp lệ, tên đăng nhập hoặc email đã tồn tại' })
  @ApiResponse({
    status: 429,
    description:
      'code OTP_RESEND_TOO_SOON (cách lần trước chưa đủ 60 giây) hoặc OTP_DAILY_LIMIT (email đã nhận 5 mã đăng ký trong 24 giờ); kèm retryAfterSeconds và header Retry-After',
  })
  @ApiResponse({ status: 503, description: 'Không gửi được email (SMTP chưa cấu hình hoặc lỗi)' })
  requestRegisterCode(@Body() dto: RegisterUserDto) {
    return this.userService.requestRegisterCode(dto);
  }

  @Post('register/verify')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Verify email OTP code and complete user registration' })
  @ApiResponse({ status: 201, description: 'Account verified and registered' })
  @ApiResponse({ status: 400, description: 'code OTP_NOT_FOUND, OTP_EXPIRED hoặc OTP_INVALID (kèm remainingAttempts)' })
  @ApiResponse({ status: 429, description: 'code OTP_ATTEMPTS_EXCEEDED: nhập sai 10 lần, mã bị hủy' })
  verifyRegister(@Body() dto: VerifyCodeDto) {
    return this.userService.verifyRegisterCode(dto);
  }

  @Post('forgot-password')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Request password reset verification OTP' })
  @ApiResponse({
    status: 201,
    description: 'Câu trả lời giống nhau dù email có tài khoản hay không (chống dò tài khoản); chỉ email có tài khoản mới nhận thư',
  })
  @ApiResponse({
    status: 429,
    description: 'code OTP_RESEND_TOO_SOON hoặc OTP_DAILY_LIMIT (5 mã quên mật khẩu mỗi email trong 24 giờ); kèm retryAfterSeconds',
  })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.userService.forgotPassword(dto);
  }

  @Post('forgot-password/verify')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Verify OTP code for password reset' })
  @ApiResponse({ status: 201, description: 'Reset OTP is valid' })
  @ApiResponse({ status: 400, description: 'code OTP_NOT_FOUND, OTP_EXPIRED hoặc OTP_INVALID' })
  @ApiResponse({ status: 429, description: 'code OTP_ATTEMPTS_EXCEEDED' })
  verifyForgotCode(@Body() dto: VerifyCodeDto) {
    return this.userService.verifyForgotCode(dto);
  }

  @Post('reset-password')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Set a new password using verified OTP' })
  @ApiResponse({ status: 201, description: 'Password reset successful' })
  @ApiResponse({ status: 400, description: 'code OTP_NOT_VERIFIED, OTP_NOT_FOUND, OTP_EXPIRED hoặc OTP_INVALID' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.userService.resetPassword(dto);
  }

  @Post('resend-code')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Resend OTP code for register or forgot password' })
  @ApiResponse({ status: 201, description: 'OTP resent successfully' })
  @ApiResponse({ status: 400, description: 'code OTP_NOT_FOUND: không có lượt nào đang chờ' })
  @ApiResponse({ status: 429, description: 'code OTP_RESEND_TOO_SOON hoặc OTP_DAILY_LIMIT; kèm retryAfterSeconds' })
  resendCode(@Body() dto: ResendCodeDto) {
    return this.userService.resendCode(dto);
  }

  @Post('login')
  @ApiTags('Authentication')
  @ApiOperation({
    summary: 'Log in to the application',
    description:
      'Đặt cookie HttpOnly fl_jwt (SameSite=Strict, Path=/, Secure khi production) và trả { message, token, user } cho client gọi API bằng Bearer.',
  })
  @ApiResponse({ status: 201, description: 'Successful login; header Set-Cookie: fl_jwt=...' })
  @ApiResponse({ status: 400, description: 'code LOGIN_INVALID_CREDENTIALS (chung cho không có tài khoản, sai mật khẩu, tài khoản chỉ dùng OAuth)' })
  @ApiResponse({
    status: 429,
    description:
      'code LOGIN_RATE_LIMITED: quá 5 lần sai cho (tài khoản, IP) hoặc 20 lần sai cho IP trong 15 phút; kèm retryAfterSeconds và header Retry-After',
  })
  async login(@Body() dto: LoginUserDto, @Req() req: Request, @Res({ passthrough: true }) response: Response) {
    const result = await this.userService.login(dto, getClientIp(req));
    setAuthCookie(response, result.token);
    return result;
  }

  @Post('logout')
  @ApiTags('Authentication')
  @ApiOperation({
    summary: 'Log out of the application (thu hồi JWT phiên, xóa cookie fl_jwt)',
    description:
      'Thu hồi JWT trong cookie fl_jwt và header Authorization: Bearer (nếu có): token đó không dùng lại được dù chưa hết hạn. Không có token hoặc token đã hết hạn vẫn trả 201.',
  })
  @ApiResponse({ status: 201, description: 'Successful logout; header Set-Cookie xóa fl_jwt' })
  @ApiResponse({ status: 500, description: 'code DB_UNAVAILABLE: không ghi được thu hồi, cookie chưa bị xóa' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) response: Response) {
    await revokeRequestSessions(req.headers);
    clearAuthCookie(response);
    return this.userService.logout();
  }

  @Get()
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('fl_jwt')
  @ApiOperation({ summary: 'Get all users (Admin only)' })
  findAll() {
    return this.userService.findAll();
  }

  @Get(':id')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('fl_jwt')
  @ApiOperation({ summary: 'Get user by ID (Admin only)' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.userService.findOne(id);
  }

  @Post()
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('fl_jwt')
  @ApiOperation({ summary: 'Create a user (Admin only)' })
  @ApiResponse({ status: 201, description: 'Tạo tài khoản thành công' })
  @ApiResponse({ status: 401, description: 'code AUTH_REQUIRED, AUTH_SESSION_INVALID, ADMIN_ACCOUNT_INVALID...' })
  @ApiResponse({ status: 403, description: 'code ADMIN_REQUIRED: phiên hợp lệ nhưng không phải quản trị viên' })
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Put(':id')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('fl_jwt')
  @ApiOperation({ summary: 'Update user details (Admin only)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) {
    return this.userService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('fl_jwt')
  @ApiOperation({ summary: 'Delete a user (Admin only)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.userService.remove(id);
  }
}
