import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiBody,
  ApiConsumes,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { AdminAuthGuard } from '../../common/guards/admin-auth.guard';
import { UserAuthGuard } from '../../common/guards/user-auth.guard';
import { OptionalUserAuthGuard } from '../../common/guards/optional-user-auth.guard';
import { NewsService } from './news.service';
import { CreateNewsDto } from './dto/create-news.dto';
import { UpdateNewsDto } from './dto/update-news.dto';
import { BulkCreateNewsDto } from './dto/bulk-create-news.dto';
import { ReviewProposalDto } from '../../common/dto/review-proposal.dto';
import { isAdminUser } from '../../common/utils/admin.util';
import { ALLOWED_IMAGE_LABEL, assertUploadedImage, imageExtensionFor, imageFileFilter } from '../../common/utils/image-upload.util';

@ApiTags('News')
@Controller('news')
export class NewsController {
  constructor(private readonly newsService: NewsService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách tin tức đã duyệt (hỗ trợ tìm kiếm, phân trang)' })
  @ApiQuery({ name: 'search', required: false, description: 'Từ khóa tìm kiếm tiêu đề hoặc nội dung' })
  @ApiQuery({ name: 'limit', required: false, description: 'Số lượng bản ghi trên một trang (mặc định 50)' })
  @ApiQuery({ name: 'page', required: false, description: 'Số thứ tự trang (bắt đầu từ 1)' })
  @ApiResponse({ status: 200, description: 'Danh sách tin tức' })
  findAll(
    @Query('search') search?: string,
    @Query('limit') limit?: number,
    @Query('page') page?: number,
  ) {
    return this.newsService.findAll(search, limit, page);
  }

  @Post('propose')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đề xuất bài viết tin tức (Dành riêng cho gói Pro và Max trở lên)' })
  @ApiResponse({ status: 201, description: 'Đề xuất thành công, chờ Admin phê duyệt' })
  @ApiResponse({ status: 403, description: 'Gói cước không đủ điều kiện (yêu cầu gói Pro trở lên)' })
  proposeNews(@Body() dto: CreateNewsDto, @Req() req: any) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    const username = req.user?.username || 'Thành viên';
    return this.newsService.propose(dto, userId, username, isAdminUser(req.user));
  }

  @Get('my-proposals')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xem các bài viết tin tức tôi đã đề xuất và trạng thái phê duyệt' })
  getMyProposals(@Req() req: any) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    return this.newsService.getMyProposals(userId);
  }

  @Get('admin/proposals')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Danh sách bài viết tin tức chờ duyệt hoặc đã duyệt (Dành cho Admin)' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'approved', 'rejected', 'all'] })
  findAdminProposals(
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.newsService.findProposals(status || 'pending', page, limit);
  }

  @Patch('admin/proposals/:id/review')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xét duyệt bài viết tin tức đề xuất (Duyệt hoặc Từ chối)' })
  reviewProposal(
    @Param('id') id: string,
    @Body() dto: ReviewProposalDto,
    @Req() req: any,
  ) {
    // AdminAuthGuard đã gắn req.user là quản trị viên.
    return this.newsService.reviewProposal(id, Number(req.user.id), dto.action, dto.reviewNote);
  }

  @Get(':id')
  @UseGuards(OptionalUserAuthGuard)
  @ApiOperation({
    summary: 'Lấy thông tin chi tiết một bài viết tin tức theo ID',
    description: 'Bài chưa duyệt chỉ quản trị viên và người đề xuất xem được; người khác nhận 404.',
  })
  @ApiResponse({ status: 200, description: 'Chi tiết bài viết' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bài viết (hoặc bài chưa duyệt)' })
  findOne(@Param('id') id: string, @Req() req: any) {
    return this.newsService.findOne(id, req.user);
  }

  @Post('upload-image')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Upload ảnh bài viết (hỗ trợ copy-paste ảnh từ trình soạn thảo Tiptap)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description: `File ảnh (${ALLOWED_IMAGE_LABEL}; không nhận SVG)`,
        },
      },
      required: ['image'],
    },
  })
  @ApiResponse({ status: 201, description: 'Upload ảnh thành công' })
  @ApiResponse({
    status: 400,
    description: 'code UPLOAD_TYPE_NOT_ALLOWED, UPLOAD_INVALID_IMAGE, hoặc quá kích thước cho phép',
  })
  @UseInterceptors(
    FileInterceptor('image', {
      storage: diskStorage({
        destination: (req, file, cb) => {
          const dir = path.join(process.cwd(), 'uploads', 'news');
          if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
          }
          cb(null, dir);
        },
        filename: (req, file, cb) => {
          // Đuôi tệp theo kiểu ảnh đã kiểm tra, không theo tên tệp client gửi.
          const ext = imageExtensionFor(file.mimetype);
          const safeName = `news-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
          cb(null, safeName);
        },
      }),
      limits: {
        fileSize: 10 * 1024 * 1024, // Tối đa 10MB
      },
      fileFilter: imageFileFilter,
    }),
  )
  uploadImage(@UploadedFile() file: any) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn hoặc dán (paste) file ảnh hợp lệ');
    }
    assertUploadedImage(file);
    return {
      message: 'Upload ảnh bài viết thành công',
      url: `/api/uploads/news/${file.filename}`,
      fileName: file.filename,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  @Post()
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Tạo mới một bài viết tin tức' })
  @ApiResponse({ status: 201, description: 'Bài viết được tạo thành công' })
  create(@Body() dto: CreateNewsDto) {
    return this.newsService.create(dto);
  }

  @Post('bulk')
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Import hàng loạt bài viết tin tức vào database (Bulk Import)' })
  @ApiBody({ type: BulkCreateNewsDto })
  @ApiResponse({ status: 201, description: 'Import hàng loạt thành công' })
  bulkCreate(@Body() bulkDto: BulkCreateNewsDto) {
    return this.newsService.bulkCreate(bulkDto.items);
  }

  @Put(':id')
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Cập nhật bài viết tin tức theo ID' })
  @ApiResponse({ status: 200, description: 'Bài viết đã được cập nhật' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bài viết cần sửa' })
  update(@Param('id') id: string, @Body() dto: UpdateNewsDto) {
    return this.newsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(AdminAuthGuard)
  @ApiOperation({ summary: 'Xóa bài viết tin tức theo ID' })
  @ApiResponse({ status: 200, description: 'Bài viết đã được xóa' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bài viết cần xóa' })
  remove(@Param('id') id: string) {
    return this.newsService.remove(id);
  }
}
