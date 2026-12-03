import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsEmail, IsIn } from 'class-validator';

/**
 * Gửi lại mã cho lượt đăng ký hoặc quên mật khẩu đang chờ.
 * Mã đổi email gửi lại qua POST /api/user-info/change-email/resend (cần đăng nhập).
 */
export class ResendCodeDto {
  @ApiProperty({ example: 'user@example.com', description: 'Địa chỉ email cần gửi lại mã xác thực' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  @IsEmail({}, { message: 'Email không đúng định dạng' })
  email: string;

  @ApiProperty({ example: 'register', enum: ['register', 'forgot'], description: 'Loại mã xác thực cần gửi lại' })
  @IsNotEmpty({ message: 'Loại mã xác thực không được để trống' })
  @IsIn(['register', 'forgot'], { message: 'Loại mã phải là register hoặc forgot' })
  type: 'register' | 'forgot';
}
