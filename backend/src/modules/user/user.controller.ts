import { Controller, Get, Post, Put, Delete, Body, Param, ParseIntPipe, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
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

const AUTH_COOKIE = 'fl_jwt';
const cookieOptions = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', maxAge: 24 * 60 * 60 * 1000, path: '/' };

@ApiTags('Users')
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post('register')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Register a new customer' })
  @ApiResponse({ status: 201, description: 'Account successfully registered' })
  @ApiResponse({ status: 400, description: 'Invalid inputs or duplicate user' })
  register(@Body() dto: RegisterUserDto) {
    return this.userService.register(dto);
  }

  @Post('register/send-code')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Send registration verification OTP to email' })
  @ApiResponse({ status: 200, description: 'OTP sent to email' })
  requestRegisterCode(@Body() dto: RegisterUserDto) {
    return this.userService.requestRegisterCode(dto);
  }

  @Post('register/verify')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Verify email OTP code and complete user registration' })
  @ApiResponse({ status: 200, description: 'Account verified and registered' })
  verifyRegister(@Body() dto: VerifyCodeDto) {
    return this.userService.verifyRegisterCode(dto);
  }

  @Post('forgot-password')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Request password reset verification OTP' })
  @ApiResponse({ status: 200, description: 'Reset code sent to email' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.userService.forgotPassword(dto);
  }

  @Post('forgot-password/verify')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Verify OTP code for password reset' })
  @ApiResponse({ status: 200, description: 'Reset OTP is valid' })
  verifyForgotCode(@Body() dto: VerifyCodeDto) {
    return this.userService.verifyForgotCode(dto);
  }

  @Post('reset-password')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Set a new password using verified OTP' })
  @ApiResponse({ status: 200, description: 'Password reset successful' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.userService.resetPassword(dto);
  }

  @Post('resend-code')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Resend OTP code for register or forgot password' })
  @ApiResponse({ status: 200, description: 'OTP resent successfully' })
  resendCode(@Body() dto: ResendCodeDto) {
    return this.userService.resendCode(dto);
  }

  @Post('login')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Log in to the application' })
  @ApiResponse({ status: 200, description: 'Successful login' })
  @ApiResponse({ status: 400, description: 'Invalid inputs or incorrect credentials' })
  async login(@Body() dto: LoginUserDto, @Res({ passthrough: true }) response: Response) {
    const result = await this.userService.login(dto);
    response.header('Set-Cookie', `${AUTH_COOKIE}=${encodeURIComponent(result.token)}; Max-Age=${cookieOptions.maxAge / 1000}; Path=/; HttpOnly; SameSite=Lax${cookieOptions.secure ? '; Secure' : ''}`);
    return result;
  }

  @Post('logout')
  @ApiTags('Authentication')
  @ApiOperation({ summary: 'Log out of the application' })
  @ApiResponse({ status: 200, description: 'Successful logout' })
  logout(@Res({ passthrough: true }) response: Response) {
    response.header('Set-Cookie', `${AUTH_COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
    return this.userService.logout();
  }

  @Get()
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Get all users' })
  findAll() {
    return this.userService.findAll();
  }

  @Get(':id')
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Get user by ID' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.userService.findOne(id);
  }

  @Post()
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Create a user (Admin only)' })
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Put(':id')
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Update user details' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) {
    return this.userService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Delete a user' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.userService.remove(id);
  }
}
