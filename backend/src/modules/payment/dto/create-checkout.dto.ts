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
    description:
      'Origin của Frontend cho success_url sau thanh toán. Bỏ trống thì dùng FRONTEND_URL; nếu gửi thì phải trùng FRONTEND_URL hoặc một mục trong CORS_ORIGINS.',
  })
  @IsOptional()
  @IsString()
  clientOrigin?: string;
}

