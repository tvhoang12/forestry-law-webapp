import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class LoginUserDto {
  @ApiProperty({ example: 'customer123', description: 'Tên đăng nhập, địa chỉ email hoặc số điện thoại' })
  @IsNotEmpty({ message: 'Tên đăng nhập, email hoặc số điện thoại không được để trống' })
  @IsString({ message: 'Tên đăng nhập, email hoặc số điện thoại phải là chuỗi ký tự' })
  username: string;

  @ApiProperty({ example: 'Password123!', description: 'Mật khẩu đăng nhập' })
  @IsNotEmpty({ message: 'Mật khẩu không được để trống' })
  @IsString({ message: 'Mật khẩu phải là chuỗi ký tự' })
  password: string;
}