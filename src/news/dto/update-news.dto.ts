import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateNewsDto {
  @ApiPropertyOptional({ example: 'Cập nhật tiêu đề' })
  title?: string;

  @ApiPropertyOptional({ example: 'Cập nhật nội dung' })
  content?: string;

  @ApiPropertyOptional({ example: 'https://example.com/media.jpg' })
  mediaUrl?: string;

  @ApiPropertyOptional({ example: 'image' })
  mediaType?: string;
}
