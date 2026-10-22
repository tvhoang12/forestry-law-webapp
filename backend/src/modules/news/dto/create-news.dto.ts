import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class CreateNewsDto {
  @ApiProperty({ example: 'Triển khai quy định mới về quản lý và bảo vệ rừng tự nhiên theo Luật Lâm nghiệp' })
  @IsNotEmpty({ message: 'Tiêu đề bài viết không được để trống' })
  @IsString({ message: 'Tiêu đề bài viết phải là chuỗi ký tự' })
  @MaxLength(300, { message: 'Tiêu đề bài viết tối đa 300 ký tự' })
  title: string;

  @ApiProperty({ example: 'Nội dung chi tiết về chính sách và quy định pháp luật lâm nghiệp...' })
  @IsNotEmpty({ message: 'Nội dung bài viết không được để trống' })
  @IsString({ message: 'Nội dung bài viết phải là chuỗi ký tự' })
  @MaxLength(200000, { message: 'Nội dung bài viết tối đa 200000 ký tự' })
  content: string;

  @ApiPropertyOptional({ example: 'https://example.com/image.jpg' })
  @IsOptional()
  @IsString({ message: 'mediaUrl phải là chuỗi ký tự' })
  @IsUrl({ require_protocol: true }, { message: 'mediaUrl phải là URL hợp lệ' })
  @MaxLength(2048, { message: 'mediaUrl tối đa 2048 ký tự' })
  mediaUrl?: string;

  @ApiPropertyOptional({ example: 'image', default: 'image' })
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
