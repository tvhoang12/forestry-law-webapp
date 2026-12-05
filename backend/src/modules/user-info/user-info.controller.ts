import {
  Controller,
  Get,
  Put,
  Post,
  Delete,
  Param,
  ParseIntPipe,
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
  ApiCookieAuth,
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
import { RetryAfterInterceptor } from '../../common/interceptors/retry-after.interceptor';
import { ALLOWED_IMAGE_LABEL, assertUploadedImage, imageExtensionFor, imageFileFilter } from '../../common/utils/image-upload.util';

interface AuthenticatedRequest extends Request {
  user?: {
    id: number;
    username: string;
    email: string;
    role: string;
  };
}

/**
 * Mọi endpoint cần đăng nhập (JwtAuthGuard): JWT qua header Authorization: Bearer hoặc cookie HttpOnly
 * fl_jwt. Lỗi 401 có code AUTH_REQUIRED, AUTH_SESSION_INVALID hoặc AUTH_ACCOUNT_NOT_FOUND.
 */
@ApiTags('User Info')
@ApiCookieAuth('fl_jwt')
@ApiResponse({ status: 401, description: 'code AUTH_REQUIRED, AUTH_SESSION_INVALID hoặc AUTH_ACCOUNT_NOT_FOUND' })
@Controller('user-info')
@UseInterceptors(RetryAfterInterceptor)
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
  @ApiResponse({
    status: 429,
    description:
      'code OTP_RESEND_TOO_SOON (cách lần trước chưa đủ 60 giây) hoặc OTP_DAILY_LIMIT (email hiện tại đã nhận 5 mã đổi email trong 24 giờ); kèm retryAfterSeconds và header Retry-After',
  })
  requestChangeEmail(@Req() req: AuthenticatedRequest, @Body() dto: RequestChangeEmailDto) {
    return this.userInfoService.requestChangeEmail(req.user!.id, dto);
  }

  @Post('change-email/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xác thực mã OTP nhận từ email cũ và cập nhật sang email mới' })
  @ApiResponse({ status: 200, description: 'Đổi email thành công' })
  @ApiResponse({ status: 400, description: 'Mã xác thực không chính xác hoặc đã hết hạn' })
  @ApiResponse({ status: 429, description: 'Nhập sai mã quá 10 lần: mã bị hủy (code OTP_ATTEMPTS_EXCEEDED)' })
  verifyChangeEmail(@Req() req: AuthenticatedRequest, @Body() dto: VerifyChangeEmailDto) {
    return this.userInfoService.verifyChangeEmail(req.user!.id, dto);
  }

  @Post('change-email/resend')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Gửi lại mã xác thực đổi email về email cũ (cho yêu cầu đổi email đang chờ)' })
  @ApiResponse({ status: 200, description: 'Đã gửi lại mã xác thực' })
  @ApiResponse({ status: 400, description: 'Không có yêu cầu đổi email nào đang chờ' })
  @ApiResponse({
    status: 429,
    description:
      'code OTP_RESEND_TOO_SOON (cách nhau tối thiểu 60 giây) hoặc OTP_DAILY_LIMIT (5 mã mỗi 24 giờ); kèm retryAfterSeconds và header Retry-After',
  })
  resendChangeEmailCode(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.resendChangeEmailCode(req.user!.id);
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
          // Đuôi tệp theo kiểu ảnh đã kiểm tra, không theo tên tệp client gửi.
          const ext = imageExtensionFor(file.mimetype);
          const userId = req.user?.id || 'user';
          const safeName = `avatar-${userId}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
          cb(null, safeName);
        },
      }),
      limits: {
        fileSize: 10 * 1024 * 1024, // Giới hạn ảnh đại diện tối đa 10MB
      },
      fileFilter: imageFileFilter,
    }),
  )
  @ApiOperation({ summary: `Tải lên ảnh đại diện cho người dùng (${ALLOWED_IMAGE_LABEL}, tối đa 10MB)` })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 200, description: 'Upload ảnh đại diện thành công' })
  @ApiResponse({
    status: 400,
    description: 'code UPLOAD_TYPE_NOT_ALLOWED (không phải jpg/png/gif/webp, SVG bị từ chối), UPLOAD_INVALID_IMAGE (nội dung không phải ảnh), hoặc vượt 10MB',
  })
  async uploadAvatar(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: any,
  ) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn file ảnh hợp lệ');
    }
    assertUploadedImage(file);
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

  @Delete('avatar')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Gỡ ảnh đại diện và tự động tạo avatar tạm thời theo 2 ký tự đầu Họ và Tên' })
  @ApiResponse({ status: 200, description: 'Gỡ ảnh đại diện và sinh avatar mặc định thành công' })
  deleteAvatar(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.deleteAvatar(req.user!.id);
  }

  // ============================================================
  // SAVED NEWS & NEWS HISTORY ENDPOINTS
  // ============================================================

  @Get('saved-news')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy danh sách bài viết tin tức đã lưu của người dùng từ database' })
  getSavedNews(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.getSavedNews(req.user!.id);
  }

  @Post('saved-news/:newsId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lưu bài viết tin tức vào database' })
  saveNews(@Req() req: AuthenticatedRequest, @Param('newsId', ParseIntPipe) newsId: number) {
    return this.userInfoService.saveNews(req.user!.id, newsId);
  }

  @Delete('saved-news/:newsId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Bỏ lưu bài viết tin tức khỏi database' })
  unsaveNews(@Req() req: AuthenticatedRequest, @Param('newsId', ParseIntPipe) newsId: number) {
    return this.userInfoService.unsaveNews(req.user!.id, newsId);
  }

  @Get('news-history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy lịch sử xem bài viết tin tức của người dùng từ database' })
  getNewsHistory(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.getNewsHistory(req.user!.id);
  }

  @Post('news-history/:newsId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ghi nhận lịch sử xem bài viết vào database' })
  recordNewsHistory(@Req() req: AuthenticatedRequest, @Param('newsId', ParseIntPipe) newsId: number) {
    return this.userInfoService.recordNewsHistory(req.user!.id, newsId);
  }

  @Delete('news-history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xóa toàn bộ lịch sử xem bài viết của người dùng trong database' })
  clearNewsHistory(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.clearNewsHistory(req.user!.id);
  }

  // ============================================================
  // SAVED DOCUMENTS & DOCUMENT HISTORY ENDPOINTS
  // ============================================================

  @Get('saved-documents')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy danh sách văn bản pháp luật đã lưu của người dùng từ database' })
  getSavedDocuments(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.getSavedDocuments(req.user!.id);
  }

  @Post('saved-documents/:documentId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lưu văn bản pháp luật vào database' })
  saveDocument(@Req() req: AuthenticatedRequest, @Param('documentId', ParseIntPipe) documentId: number) {
    return this.userInfoService.saveDocument(req.user!.id, documentId);
  }

  @Delete('saved-documents/:documentId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Bỏ lưu văn bản pháp luật khỏi database' })
  unsaveDocument(@Req() req: AuthenticatedRequest, @Param('documentId', ParseIntPipe) documentId: number) {
    return this.userInfoService.unsaveDocument(req.user!.id, documentId);
  }

  @Get('document-history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy lịch sử xem văn bản pháp luật của người dùng từ database' })
  getDocumentHistory(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.getDocumentHistory(req.user!.id);
  }

  @Post('document-history/:documentId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ghi nhận lịch sử xem văn bản vào database' })
  recordDocumentHistory(@Req() req: AuthenticatedRequest, @Param('documentId', ParseIntPipe) documentId: number) {
    return this.userInfoService.recordDocumentHistory(req.user!.id, documentId);
  }

  @Delete('document-history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xóa toàn bộ lịch sử xem văn bản của người dùng trong database' })
  clearDocumentHistory(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.clearDocumentHistory(req.user!.id);
  }

  // ============================================================
  // USER APPOINTMENTS ENDPOINTS
  // Đặt lịch tư vấn đang phát triển, chưa chính thức: tắt cả hai endpoint dưới đây
  // để không trang nào gọi tới được. Mở lại cùng lúc với AppointmentsModule.
  // ============================================================

  /*
  @Get('appointments')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy danh sách lịch hẹn tư vấn của người dùng từ database' })
  getUserAppointments(@Req() req: AuthenticatedRequest) {
    return this.userInfoService.getUserAppointments(req.user!.id);
  }

  @Delete('appointments/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Hủy lịch hẹn tư vấn trong database' })
  cancelUserAppointment(@Req() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.userInfoService.cancelUserAppointment(req.user!.id, id);
  }
  */
}

