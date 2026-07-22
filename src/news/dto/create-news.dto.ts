import { ApiProperty } from '@nestjs/swagger';

export class CreateNewsDto {
  @ApiProperty({ example: 'Tin tức Luật Lâm Nghiệp mới nhất' })
  title: string;

  @ApiProperty({ example: 'Nội dung chi tiết bài viết tin tức' })
  content: string;

  @ApiProperty({ example: 'https://example.com/media.jpg', required: false })
  mediaUrl?: string;

  @ApiProperty({ example: 'image', required: false })
  mediaType?: string;
}
