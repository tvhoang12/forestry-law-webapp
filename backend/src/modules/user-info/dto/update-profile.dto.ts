import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateProfileDto {
  @ApiPropertyOptional({ description: 'Họ của người dùng', example: 'Nguyễn' })
  @IsOptional()
  @IsString({ message: 'Họ phải là chuỗi ký tự.' })
  @MaxLength(100, { message: 'Họ tối đa 100 ký tự.' })
  firstName?: string;

  @ApiPropertyOptional({ description: 'Tên của người dùng', example: 'Văn A' })
  @IsOptional()
  @IsString({ message: 'Tên phải là chuỗi ký tự.' })
  @MaxLength(100, { message: 'Tên tối đa 100 ký tự.' })
  lastName?: string;

  @ApiPropertyOptional({ description: 'Số điện thoại', example: '0912345678' })
  @IsOptional()
  @IsString({ message: 'Số điện thoại phải là chuỗi ký tự.' })
  @MaxLength(50, { message: 'Số điện thoại tối đa 50 ký tự.' })
  phoneNumber?: string;

  @ApiPropertyOptional({ description: 'Đường dẫn ảnh đại diện (URL hoặc data URI)' })
  @IsOptional()
  @IsString({ message: 'Ảnh đại diện phải là chuỗi ký tự.' })
  avatarUrl?: string;
}
