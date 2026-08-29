import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class SignupDto {
  @ApiProperty({ example: 'testuser' })
  @IsNotEmpty({ message: 'username không được để trống' })
  @IsString({ message: 'username phải là chuỗi' })
  username: string;

  @ApiProperty({ example: 'Password123!' })
  @IsNotEmpty({ message: 'password không được để trống' })
  @IsString({ message: 'password phải là chuỗi' })
  password: string;

  @ApiProperty({ example: 'test@example.com' })
  @IsNotEmpty({ message: 'email không được để trống' })
  @IsEmail({}, { message: 'email không đúng định dạng' })
  email: string;
}

