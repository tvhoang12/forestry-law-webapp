import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { NewsMediaDto } from './create-news.dto';

export class UpdateNewsDto {
  @ApiPropertyOptional({ example: 'Cập nhật tiêu đề bài viết' })
  @IsOptional()
  @IsString({ message: 'Tiêu đề phải là chuỗi ký tự' })
  @MaxLength(300, { message: 'Tiêu đề bài viết tối đa 300 ký tự' })
  title?: string;

  @ApiPropertyOptional({ example: 'Cập nhật nội dung chi tiết bài viết...' })
  @IsOptional()
  @IsString({ message: 'Nội dung phải là chuỗi ký tự' })
  @MaxLength(200000, { message: 'Nội dung bài viết tối đa 200000 ký tự' })
  content?: string;

  @ApiPropertyOptional({
    description: 'Danh sách metadata các file ảnh/video trong bài viết',
    type: [NewsMediaDto],
  })
  @IsOptional()
  @IsArray({ message: 'media phải là một mảng danh sách metadata ảnh/video' })
  @ValidateNested({ each: true })
  @Type(() => NewsMediaDto)
  media?: NewsMediaDto[];

  @ApiPropertyOptional({ example: '/api/uploads/news/image.jpg' })
  @IsOptional()
  @IsString({ message: 'mediaUrl phải là chuỗi ký tự' })
  @MaxLength(2048, { message: 'mediaUrl tối đa 2048 ký tự' })
  mediaUrl?: string;

  @ApiPropertyOptional({
    description: 'Ảnh thumbnail hiển thị ở thẻ tin tức (đường dẫn trả về từ POST /news/upload-image hoặc URL ngoài); chuỗi rỗng = không có thumbnail',
    example: '/api/uploads/news/news-1718000000-123456789.jpg',
  })
  @IsOptional()
  @IsString({ message: 'thumbnailUrl phải là chuỗi ký tự' })
  @MaxLength(1000, { message: 'thumbnailUrl tối đa 1000 ký tự' })
  thumbnailUrl?: string;

  @ApiPropertyOptional({ example: 'image' })
  @IsOptional()
  @IsString({ message: 'mediaType phải là chuỗi ký tự' })
  @MaxLength(20, { message: 'mediaType tối đa 20 ký tự' })
  mediaType?: string;

  @ApiPropertyOptional({ example: 'Chính sách pháp luật' })
  @IsOptional()
  @IsString({ message: 'categoryName phải là chuỗi ký tự' })
  @MaxLength(150)
  categoryName?: string;
}
