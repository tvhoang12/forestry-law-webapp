import { ApiProperty } from '@nestjs/swagger';

export class LoginUserDto {
  @ApiProperty({ example: 'customer123' })
  username: string;

  @ApiProperty({ example: 'Password123!' })
  password: string;
}
