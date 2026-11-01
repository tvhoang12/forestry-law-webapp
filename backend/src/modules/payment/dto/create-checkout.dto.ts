import { IsNotEmpty, IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateCheckoutDto {
  @ApiProperty({
    example: 'plus',
    description: 'Mã gói cước cần đăng ký (plus, pro, max)',
  })
  @IsNotEmpty({ message: 'Mã gói cước không được để trống' })
  @IsString()
  planCode: string;

  @ApiProperty({
    example: 'https://forestrylaw.app',
    required: false,
    description: 'URL của Frontend để cấu hình success_url redirect sau thanh toán',
  })
  @IsOptional()
  @IsString()
  clientOrigin?: string;
}

