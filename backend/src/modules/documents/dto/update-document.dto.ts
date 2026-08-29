import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UpdateDocumentDto {
  @ApiPropertyOptional({ example: 'Nghị định 156/2018/NĐ-CP (Sửa đổi)' })
  @IsOptional()
  @IsString({ message: 'title phải là chuỗi' })
  title?: string;

  @ApiPropertyOptional({ example: 'Cập nhật nội dung mô tả' })
  @IsOptional()
  @IsString({ message: 'description phải là chuỗi' })
  description?: string;

  @ApiPropertyOptional({ example: 'https://example.com/document.pdf' })
  @IsOptional()
  @IsString({ message: 'fileUrl phải là chuỗi' })
  fileUrl?: string;

  @ApiPropertyOptional({ example: 'pdf' })
  @IsOptional()
  @IsString({ message: 'fileType phải là chuỗi' })
  fileType?: string;
}

