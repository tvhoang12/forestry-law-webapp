import { ApiProperty } from '@nestjs/swagger';

export class RegisterUserDto {
  @ApiProperty({ example: 'customer123' })
  username: string;

  @ApiProperty({ example: 'Nguyễn' })
  firstName: string;

  @ApiProperty({ example: 'Văn A' })
  lastName: string;

  @ApiProperty({ example: '0987654321' })
  phoneNumber: string;

  @ApiProperty({ example: 'customer@example.com' })
  email: string;

  @ApiProperty({ example: 'Password123!' })
  password: string;

  @ApiProperty({ example: 'Password123!' })
  reCheckPassword: string;
}
