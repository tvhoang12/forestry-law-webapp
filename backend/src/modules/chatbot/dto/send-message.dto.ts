import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class SendMessageDto {
  @ApiProperty({
    description: "User's question or message regarding forestry law",
    example: 'Quy định về bảo vệ rừng đặc dụng là gì?',
  })
  @IsNotEmpty()
  @IsString()
  message: string;
}
