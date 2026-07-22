import { ApiProperty } from '@nestjs/swagger';

export class SigninDto {
  @ApiProperty({ example: 'testuser' })
  username: string;

  @ApiProperty({ example: 'Password123!' })
  password: string;
}
