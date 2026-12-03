import { IsEmail, IsNotEmpty, IsOptional, IsString, Length } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class VerifyChangeEmailDto {
  @ApiProperty({ description: 'Mã xác thực OTP gồm 6 chữ số gửi về email cũ của tài khoản', example: '123456' })
  @IsNotEmpty({ message: 'Mã xác thực không được để trống.' })
  @IsString({ message: 'Mã xác thực phải là chuỗi ký tự.' })
  @Length(6, 6, { message: 'Mã xác thực phải chính xác 6 chữ số.' })
  code: string;

  @ApiProperty({ description: 'Địa chỉ email mới cần đổi sang', example: 'new_email@example.com' })
  @IsNotEmpty({ message: 'Email mới không được để trống.' })
  @IsEmail({}, { message: 'Địa chỉ email mới không đúng định dạng.' })
  newEmail: string;

  @ApiPropertyOptional({
    description: 'Không dùng: mã đổi email gắn với tài khoản đang đăng nhập. Giữ trường này để client gửi kèm không bị từ chối.',
    example: 'old_email@example.com',
  })
  @IsOptional()
  @IsEmail({}, { message: 'Địa chỉ email cũ không đúng định dạng.' })
  email?: string;
}
