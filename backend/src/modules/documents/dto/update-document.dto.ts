import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateDocumentDto {
  @ApiPropertyOptional({ example: 'Nghị định 156/2018/NĐ-CP (Sửa đổi)' })
  title?: string;

  @ApiPropertyOptional({ example: 'Cập nhật nội dung mô tả' })
  description?: string;

  @ApiPropertyOptional({ example: 'https://example.com/document.pdf' })
  fileUrl?: string;

  @ApiPropertyOptional({ example: 'pdf' })
  fileType?: string;
}
