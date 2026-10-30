import { IsEmail, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RequestChangeEmailDto {
  @ApiProperty({ description: 'Địa chỉ email mới muốn thay đổi', example: 'new_email@example.com' })
  @IsNotEmpty({ message: 'Email mới không được để trống.' })
  @IsEmail({}, { message: 'Địa chỉ email mới không đúng định dạng.' })
  newEmail: string;
}
