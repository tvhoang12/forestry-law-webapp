import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UpdateNewsDto {
  @ApiPropertyOptional({ example: 'Cập nhật tiêu đề bài viết' })
  @IsOptional()
  @IsString({ message: 'Tiêu đề phải là chuỗi ký tự' })
  title?: string;

  @ApiPropertyOptional({ example: 'Cập nhật nội dung chi tiết bài viết...' })
  @IsOptional()
  @IsString({ message: 'Nội dung phải là chuỗi ký tự' })
  content?: string;

  @ApiPropertyOptional({ example: 'https://example.com/image.jpg' })
  @IsOptional()
  @IsString({ message: 'mediaUrl phải là chuỗi ký tự' })
  mediaUrl?: string;

  @ApiPropertyOptional({ example: 'image' })
  @IsOptional()
  @IsString({ message: 'mediaType phải là chuỗi ký tự' })
  mediaType?: string;

  @ApiPropertyOptional({ example: 'Chính sách pháp luật' })
  @IsOptional()
  @IsString({ message: 'categoryName phải là chuỗi ký tự' })
  categoryName?: string;
}
