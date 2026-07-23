import { ApiProperty } from '@nestjs/swagger';

export class SendMessageDto {
  @ApiProperty({
    description: "User's question or message regarding forestry law",
    example: 'Quy định về bảo vệ rừng đặc dụng là gì?',
  })
  message: string;
}
