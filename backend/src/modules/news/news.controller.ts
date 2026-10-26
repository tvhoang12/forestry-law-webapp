import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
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
import { NewsService } from './news.service';
import { CreateNewsDto } from './dto/create-news.dto';
import { UpdateNewsDto } from './dto/update-news.dto';
import { BulkCreateNewsDto } from './dto/bulk-create-news.dto';

@ApiTags('News')
@Controller('news')
export class NewsController {
  constructor(private readonly newsService: NewsService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách tin tức (hỗ trợ tìm kiếm, phân trang)' })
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

  @Get(':id')
  @ApiOperation({ summary: 'Lấy thông tin chi tiết một bài viết tin tức theo ID' })
  @ApiResponse({ status: 200, description: 'Chi tiết bài viết' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bài viết' })
  findOne(@Param('id') id: string) {
    return this.newsService.findOne(id);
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
          description: 'File ảnh (jpg, jpeg, png, gif, webp, svg)',
        },
      },
      required: ['image'],
    },
  })
  @ApiResponse({ status: 201, description: 'Upload ảnh thành công' })
  @ApiResponse({ status: 400, description: 'File không hợp lệ hoặc quá kích thước cho phép' })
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
          const ext = path.extname(file.originalname).toLowerCase() || '.png';
          const safeName = `news-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
          cb(null, safeName);
        },
      }),
      limits: {
        fileSize: 10 * 1024 * 1024, // Tối đa 10MB
      },
      fileFilter: (req, file, cb) => {
        if (!file.mimetype.match(/\/(jpg|jpeg|png|gif|webp|svg\+xml)$/)) {
          return cb(new BadRequestException('Chỉ cho phép tải lên file ảnh (jpg, jpeg, png, gif, webp, svg)'), false);
        }
        cb(null, true);
      },
    }),
  )
  uploadImage(@UploadedFile() file: any) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn hoặc dán (paste) file ảnh hợp lệ');
    }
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
