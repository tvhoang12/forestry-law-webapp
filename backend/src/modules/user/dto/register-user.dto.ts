import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsEmail, MinLength } from 'class-validator';

export class RegisterUserDto {
  @ApiProperty({ example: 'customer123', description: 'Tên đăng nhập của tài khoản' })
  @IsNotEmpty({ message: 'Tên đăng nhập không được để trống' })
  @IsString({ message: 'Tên đăng nhập phải là chuỗi' })
  username: string;

  @ApiProperty({ example: 'Nguyễn', description: 'Họ của khách hàng' })
  @IsNotEmpty({ message: 'Họ không được để trống' })
  @IsString({ message: 'Họ phải là chuỗi' })
  firstName: string;

  @ApiProperty({ example: 'Văn A', description: 'Tên của khách hàng' })
  @IsNotEmpty({ message: 'Tên không được để trống' })
  @IsString({ message: 'Tên phải là chuỗi' })
  lastName: string;

  @ApiProperty({ example: '0987654321', description: 'Số điện thoại liên hệ' })
  @IsNotEmpty({ message: 'Số điện thoại không được để trống' })
  @IsString({ message: 'Số điện thoại phải là chuỗi' })
  phoneNumber: string;

  @ApiProperty({ example: 'customer@example.com', description: 'Địa chỉ email' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  @IsEmail({}, { message: 'Email không đúng định dạng' })
  email: string;

  @ApiProperty({ example: 'Password123!', description: 'Mật khẩu đăng ký' })
  @IsNotEmpty({ message: 'Mật khẩu không được để trống' })
  @IsString({ message: 'Mật khẩu phải là chuỗi' })
  @MinLength(8, { message: 'Mật khẩu phải chứa ít nhất 8 ký tự' })
  password: string;

  @ApiProperty({ example: 'Password123!', description: 'Xác nhận lại mật khẩu' })
  @IsNotEmpty({ message: 'Xác nhận mật khẩu không được để trống' })
  @IsString({ message: 'Xác nhận mật khẩu phải là chuỗi' })
  reCheckPassword: string;
}

