import { ApiProperty } from '@nestjs/swagger';

export class CreateDocumentDto {
  @ApiProperty({ example: 'Nghị định 156/2018/NĐ-CP' })
  title: string;

  @ApiProperty({ example: 'Quy định chi tiết thi hành một số điều của Luật Lâm nghiệp' })
  description: string;

  @ApiProperty({ example: 'https://example.com/document.pdf', required: false })
  fileUrl?: string;

  @ApiProperty({ example: 'pdf', required: false })
  fileType?: string;
}
