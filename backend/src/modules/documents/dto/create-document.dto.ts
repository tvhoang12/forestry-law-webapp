import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateDocumentDto {
  @ApiProperty({ example: 'Nghị định 156/2018/NĐ-CP' })
  @IsNotEmpty({ message: 'title không được để trống' })
  @IsString({ message: 'title phải là chuỗi' })
  title: string;

  @ApiProperty({ example: 'Quy định chi tiết thi hành một số điều của Luật Lâm nghiệp' })
  @IsNotEmpty({ message: 'description không được để trống' })
  @IsString({ message: 'description phải là chuỗi' })
  description: string;

  @ApiProperty({ example: 'https://example.com/document.pdf', required: false })
  @IsOptional()
  @IsString({ message: 'fileUrl phải là chuỗi' })
  fileUrl?: string;

  @ApiProperty({ example: 'pdf', required: false })
  @IsOptional()
  @IsString({ message: 'fileType phải là chuỗi' })
  fileType?: string;
}

