import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsEmail, IsIn } from 'class-validator';

export class ResendCodeDto {
  @ApiProperty({ example: 'user@example.com', description: 'Địa chỉ email cần gửi lại mã xác thực' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  @IsEmail({}, { message: 'Email không đúng định dạng' })
  email: string;

  @ApiProperty({ example: 'register', enum: ['register', 'forgot', 'change-email'], description: 'Loại mã xác thực cần gửi lại' })
  @IsNotEmpty({ message: 'Loại mã xác thực không được để trống' })
  @IsIn(['register', 'forgot', 'change-email'], { message: 'Loại mã phải là register, forgot hoặc change-email' })
  type: 'register' | 'forgot' | 'change-email';

  @ApiProperty({ example: 'new_email@example.com', required: false, description: 'Địa chỉ email mới (dùng khi loại là change-email)' })
  newEmail?: string;
}
