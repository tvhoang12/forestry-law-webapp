import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class NewsMediaDto {
  @ApiProperty({
    description: 'Đường dẫn URL hoặc đường dẫn nội bộ (/uploads/...) của media',
    example: '/api/uploads/news/news-1718000000-123456789.png',
  })
  @IsNotEmpty({ message: 'URL của media không được để trống' })
  @IsString({ message: 'URL của media phải là chuỗi ký tự' })
  url: string;

  @ApiProperty({
    description: 'Loại media (image hoặc video)',
    enum: ['image', 'video'],
    default: 'image',
    example: 'image',
  })
  @IsNotEmpty({ message: 'Loại media không được để trống' })
  @IsString({ message: 'Loại media phải là chuỗi ký tự' })
  @IsIn(['image', 'video'], { message: 'Loại media phải là image hoặc video' })
  type: 'image' | 'video';

  @ApiPropertyOptional({
    description: 'Tên file của media',
    example: 'news-1718000000-123456789.png',
  })
  @IsOptional()
  @IsString({ message: 'fileName phải là chuỗi ký tự' })
  fileName?: string;

  @ApiPropertyOptional({
    description: 'Dung lượng file (bytes)',
    example: 1048576,
  })
  @IsOptional()
  @IsNumber({}, { message: 'size phải là số (bytes)' })
  size?: number;

  @ApiPropertyOptional({
    description: 'MIME type của media',
    example: 'image/png',
  })
  @IsOptional()
  @IsString({ message: 'mimeType phải là chuỗi ký tự' })
  mimeType?: string;

  @ApiPropertyOptional({
    description: 'Chú thích hoặc văn bản thay thế (caption/alt)',
    example: 'Ảnh minh họa hiện trường rừng tự nhiên',
  })
  @IsOptional()
  @IsString({ message: 'caption phải là chuỗi ký tự' })
  caption?: string;
}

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

  @ApiPropertyOptional({
    description: 'Danh sách metadata các file ảnh/video trong bài viết',
    type: [NewsMediaDto],
  })
  @IsOptional()
  @IsArray({ message: 'media phải là một mảng danh sách metadata ảnh/video' })
  @ValidateNested({ each: true })
  @Type(() => NewsMediaDto)
  media?: NewsMediaDto[];

  @ApiPropertyOptional({
    description: 'Đường dẫn ảnh đại diện/media chính (hỗ trợ URL tương đối /uploads hoặc URL ngoài)',
    example: '/api/uploads/news/image.jpg',
  })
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
