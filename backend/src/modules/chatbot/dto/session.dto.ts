import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateSessionDto {
  @ApiPropertyOptional({
    description: 'Initial Title of the Chat Session',
    example: 'Tư vấn bảo vệ rừng đặc dụng',
  })
  @IsOptional()
  @IsString()
  title?: string;
}

export class UpdateSessionDto {
  @ApiPropertyOptional({
    description: 'New Title of the Chat Session',
    example: 'Tra cứu xử phạt lâm sản',
  })
  @IsOptional()
  @IsString()
  title?: string;
}
