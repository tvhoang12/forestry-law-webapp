import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ example: 'staff_member' })
  @IsNotEmpty({ message: 'username không được để trống' })
  @IsString({ message: 'username phải là chuỗi' })
  username: string;

  @ApiProperty({ example: 'staff@forestrylaw.com' })
  @IsNotEmpty({ message: 'email không được để trống' })
  @IsEmail({}, { message: 'email không đúng định dạng' })
  email: string;

  @ApiProperty({ example: 'SecureStaffPass99!' })
  @IsNotEmpty({ message: 'password không được để trống' })
  @IsString({ message: 'password phải là chuỗi' })
  password: string;

  @ApiProperty({ example: 'staff' })
  @IsNotEmpty({ message: 'role không được để trống' })
  @IsString({ message: 'role phải là chuỗi' })
  role: string;

  @ApiPropertyOptional({ example: 'Trần' })
  @IsOptional()
  @IsString({ message: 'firstName phải là chuỗi' })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Thị B' })
  @IsOptional()
  @IsString({ message: 'lastName phải là chuỗi' })
  lastName?: string;

  @ApiPropertyOptional({ example: '0912345678' })
  @IsOptional()
  @IsString({ message: 'phoneNumber phải là chuỗi' })
  phoneNumber?: string;
}

