import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiConsumes,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { Request } from 'express';
import { UserInfoService } from './user-info.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { RequestChangeEmailDto } from './dto/request-change-email.dto';
import { VerifyChangeEmailDto } from './dto/verify-change-email.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

interface AuthenticatedRequest extends Request {
  user?: {
    id: number;
    username: string;
    email: string;
    role: string;
  };
}

@ApiTags('User Info')
@Controller('user-info')
export class UserInfoController {
  constructor(private readonly userInfoService: UserInfoService) {}

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy thông tin cá nhân của người dùng hiện tại' })
  @ApiResponse({ status: 200, description: 'Thông tin tài khoản' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập hoặc phiên hết hạn' })
  getProfile(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.getProfile(req.user!.id);
  }

  @Put('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cập nhật thông tin cá nhân (họ tên, số điện thoại, avatar)' })
  @ApiResponse({ status: 200, description: 'Cập nhật thông tin thành công' })
  @ApiResponse({ status: 400, description: 'Dữ liệu không hợp lệ' })
  updateProfile(@Req() req: AuthenticatedRequest, @Body() dto: UpdateProfileDto) {
    return this.userInfoService.updateProfile(req.user!.id, dto);
  }

  @Post('change-email/request')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Yêu cầu đổi email mới - Hệ thống sẽ gửi OTP về email cũ hiện tại của tài khoản' })
  @ApiResponse({ status: 200, description: 'Mã OTP đã được gửi về email cũ' })
  @ApiResponse({ status: 400, description: 'Email trùng lặp hoặc không hợp lệ' })
  requestChangeEmail(@Req() req: AuthenticatedRequest, @Body() dto: RequestChangeEmailDto) {
    return this.userInfoService.requestChangeEmail(req.user!.id, dto);
  }

  @Post('change-email/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xác thực mã OTP nhận từ email cũ và cập nhật sang email mới' })
  @ApiResponse({ status: 200, description: 'Đổi email thành công' })
  @ApiResponse({ status: 400, description: 'Mã xác thực không chính xác hoặc đã hết hạn' })
  verifyChangeEmail(@Req() req: AuthenticatedRequest, @Body() dto: VerifyChangeEmailDto) {
    const userId = req.user?.id || null;
    return this.userInfoService.verifyChangeEmail(userId, dto);
  }

  @Post('change-email/resend')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Gửi lại mã xác thực đổi email về email cũ' })
  @ApiResponse({ status: 200, description: 'Đã gửi lại mã xác thực' })
  resendChangeEmailCode(@Req() req: AuthenticatedRequest, @Body() body: { newEmail: string }) {
    return this.userInfoService.resendChangeEmailCode(req.user!.id, body.newEmail);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đổi mật khẩu tài khoản' })
  @ApiResponse({ status: 200, description: 'Đổi mật khẩu thành công' })
  @ApiResponse({ status: 400, description: 'Mật khẩu hiện tại không đúng hoặc mật khẩu mới không hợp lệ' })
  changePassword(@Req() req: AuthenticatedRequest, @Body() dto: ChangePasswordDto) {
    return this.userInfoService.changePassword(req.user!.id, dto);
  }

  @Post('avatar')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, file, cb) => {
          const dir = path.join(process.cwd(), 'uploads', 'avatars');
          if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
          }
          cb(null, dir);
        },
        filename: (req: any, file, cb) => {
          const ext = path.extname(file.originalname).toLowerCase() || '.png';
          const userId = req.user?.id || 'user';
          const safeName = `avatar-${userId}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
          cb(null, safeName);
        },
      }),
      limits: {
        fileSize: 10 * 1024 * 1024, // Giới hạn ảnh đại diện tối đa 10MB
      },
      fileFilter: (req, file, cb) => {
        if (!file.mimetype.match(/\/(jpg|jpeg|png|gif|webp|svg\+xml)$/)) {
          return cb(
            new BadRequestException('Chỉ cho phép tải lên file ảnh (jpg, jpeg, png, gif, webp, svg)'),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  @ApiOperation({ summary: 'Tải lên ảnh đại diện cho người dùng (tối đa 10MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 200, description: 'Upload ảnh đại diện thành công' })
  @ApiResponse({ status: 400, description: 'File không hợp lệ hoặc kích thước vượt quá 10MB' })
  async uploadAvatar(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: any,
  ) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn file ảnh hợp lệ');
    }
    const avatarUrl = `/api/uploads/avatars/${file.filename}`;
    await this.userInfoService.updateProfile(req.user!.id, { avatarUrl });
    return {
      success: true,
      statusCode: 200,
      message: 'Cập nhật ảnh đại diện thành công',
      data: {
        avatarUrl,
        fileName: file.filename,
      },
    };
  }
}

