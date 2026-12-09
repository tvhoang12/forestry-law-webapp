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
    deprecated: true,
    description:
      'Không còn được dùng. Mã VietQR hiện ra ngay trên trang nên không có bước chuyển hướng về Frontend. ' +
      'Trường này chỉ được giữ để các bản Frontend đã tải sẵn trong trình duyệt không bị lỗi 400.',
  })
  @IsOptional()
  @IsString()
  clientOrigin?: string;
}

