import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePasswordDto {
  @ApiProperty({ description: 'Mật khẩu hiện tại của người dùng' })
  @IsNotEmpty({ message: 'Mật khẩu hiện tại không được để trống.' })
  @IsString({ message: 'Mật khẩu hiện tại phải là chuỗi ký tự.' })
  currentPassword: string;

  @ApiProperty({ description: 'Mật khẩu mới' })
  @IsNotEmpty({ message: 'Mật khẩu mới không được để trống.' })
  @IsString({ message: 'Mật khẩu mới phải là chuỗi ký tự.' })
  @MinLength(8, { message: 'Mật khẩu mới phải có tối thiểu 8 ký tự.' })
  newPassword: string;

  @ApiProperty({ description: 'Xác nhận mật khẩu mới' })
  @IsNotEmpty({ message: 'Xác nhận mật khẩu mới không được để trống.' })
  @IsString({ message: 'Xác nhận mật khẩu mới phải là chuỗi ký tự.' })
  confirmPassword: string;
}
