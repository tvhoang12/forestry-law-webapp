import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UpdateNewsDto {
  @ApiPropertyOptional({
    example: 'Cập nhật tiêu đề bài viết',
    description: 'Tiêu đề bài viết tin tức',
  })
  @IsOptional()
  @IsString({ message: 'Tiêu đề phải là chuỗi ký tự' })
  title?: string;

  @ApiPropertyOptional({
    example: 'Cập nhật nội dung chi tiết bài viết...',
    description: 'Nội dung bài viết tin tức',
  })
  @IsOptional()
  @IsString({ message: 'Nội dung phải là chuỗi ký tự' })
  content?: string;

  @ApiPropertyOptional({
    example: 'https://images.unsplash.com/photo-1542273917363-3b1817f69a2d?auto=format&fit=crop&w=1200&q=80',
    description: 'Đường dẫn hình ảnh hoặc media minh họa',
  })
  @IsOptional()
  @IsString({ message: 'mediaUrl phải là chuỗi ký tự' })
  mediaUrl?: string;

  @ApiPropertyOptional({
    example: 'image',
    description: 'Loại phương tiện truyền thông (image/video)',
  })
  @IsOptional()
  @IsString({ message: 'mediaType phải là chuỗi ký tự' })
  mediaType?: string;
}
