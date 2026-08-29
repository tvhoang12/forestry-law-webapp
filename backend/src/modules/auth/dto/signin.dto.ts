import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class SigninDto {
  @ApiProperty({ example: 'testuser' })
  @IsNotEmpty({ message: 'username không được để trống' })
  @IsString({ message: 'username phải là chuỗi' })
  username: string;

  @ApiProperty({ example: 'Password123!' })
  @IsNotEmpty({ message: 'password không được để trống' })
  @IsString({ message: 'password phải là chuỗi' })
  password: string;
}

