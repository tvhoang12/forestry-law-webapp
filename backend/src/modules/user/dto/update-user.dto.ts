import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'updated_email@example.com' })
  email?: string;

  @ApiPropertyOptional({ example: 'Nguyễn' })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Văn A' })
  lastName?: string;

  @ApiPropertyOptional({ example: '0987654321' })
  phoneNumber?: string;

  @ApiPropertyOptional({ example: 'NewPassword123!' })
  password?: string;

  @ApiPropertyOptional({ example: 'customer' })
  role?: string;
}
