import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateNewsDto {
  @ApiProperty({
    example: 'Triển khai quy định mới về quản lý và bảo vệ rừng tự nhiên theo Luật Lâm nghiệp',
    description: 'Tiêu đề bài viết tin tức',
  })
  @IsNotEmpty({ message: 'Tiêu đề bài viết không được để trống' })
  @IsString({ message: 'Tiêu đề bài viết phải là chuỗi ký tự' })
  title: string;

  @ApiProperty({
    example: 'Nội dung chi tiết về chính sách và quy định pháp luật lâm nghiệp...',
    description: 'Nội dung bài viết tin tức',
  })
  @IsNotEmpty({ message: 'Nội dung bài viết không được để trống' })
  @IsString({ message: 'Nội dung bài viết phải là chuỗi ký tự' })
  content: string;

  @ApiPropertyOptional({
    example: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=80',
    description: 'Đường dẫn hình ảnh hoặc media minh họa',
  })
  @IsOptional()
  @IsString({ message: 'mediaUrl phải là chuỗi ký tự' })
  mediaUrl?: string;

  @ApiPropertyOptional({
    example: 'image',
    description: 'Loại phương tiện truyền thông (image/video)',
    default: 'image',
  })
  @IsOptional()
  @IsString({ message: 'mediaType phải là chuỗi ký tự' })
  mediaType?: string;
}
