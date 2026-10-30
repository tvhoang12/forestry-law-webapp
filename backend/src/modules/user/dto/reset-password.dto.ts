import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsEmail, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({ example: 'user@example.com', description: 'Địa chỉ email tài khoản' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  @IsEmail({}, { message: 'Email không đúng định dạng' })
  email: string;

  @ApiProperty({ example: '778966', description: 'Mã xác thực hoặc reset token đã được kiểm tra' })
  @IsNotEmpty({ message: 'Mã xác thực không được để trống' })
  @IsString({ message: 'Mã xác thực phải là chuỗi' })
  code: string;

  @ApiProperty({ example: 'NewPassword123!', description: 'Mật khẩu mới' })
  @IsNotEmpty({ message: 'Mật khẩu mới không được để trống' })
  @IsString({ message: 'Mật khẩu mới phải là chuỗi' })
  @MinLength(8, { message: 'Mật khẩu mới phải có ít nhất 8 ký tự' })
  password: string;

  @ApiProperty({ example: 'NewPassword123!', description: 'Nhập lại mật khẩu mới' })
  @IsNotEmpty({ message: 'Nhập lại mật khẩu mới không được để trống' })
  @IsString({ message: 'Nhập lại mật khẩu mới phải là chuỗi' })
  reCheckPassword: string;
}
