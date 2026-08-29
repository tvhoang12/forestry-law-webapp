import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'updated_email@example.com' })
  @IsOptional()
  @IsEmail({}, { message: 'email không đúng định dạng' })
  email?: string;

  @ApiPropertyOptional({ example: 'Nguyễn' })
  @IsOptional()
  @IsString({ message: 'firstName phải là chuỗi' })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Văn A' })
  @IsOptional()
  @IsString({ message: 'lastName phải là chuỗi' })
  lastName?: string;

  @ApiPropertyOptional({ example: '0987654321' })
  @IsOptional()
  @IsString({ message: 'phoneNumber phải là chuỗi' })
  phoneNumber?: string;

  @ApiPropertyOptional({ example: 'NewPassword123!' })
  @IsOptional()
  @IsString({ message: 'password phải là chuỗi' })
  password?: string;

  @ApiPropertyOptional({ example: 'customer' })
  @IsOptional()
  @IsString({ message: 'role phải là chuỗi' })
  role?: string;
}

