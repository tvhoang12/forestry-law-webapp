import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { UseGuards } from '@nestjs/common';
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
