import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateUserDto {
  @ApiProperty({ example: 'staff_member' })
  username: string;

  @ApiProperty({ example: 'staff@forestrylaw.com' })
  email: string;

  @ApiProperty({ example: 'SecureStaffPass99!' })
  password: string;

  @ApiProperty({ example: 'staff' })
  role: string;

  @ApiPropertyOptional({ example: 'Trần' })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Thị B' })
  lastName?: string;

  @ApiPropertyOptional({ example: '0912345678' })
  phoneNumber?: string;
}
