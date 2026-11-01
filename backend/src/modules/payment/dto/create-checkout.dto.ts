import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateCheckoutDto {
  @ApiProperty({
    description: 'Mã gói cước muốn đăng ký (plus, pro, max)',
    example: 'plus',
  })
  @IsNotEmpty({ message: 'Mã gói cước không được để trống' })
  @IsString({ message: 'Mã gói cước phải là chuỗi ký tự' })
  planCode: string;
}
