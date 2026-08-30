import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsArray } from 'class-validator';

export class ChatHistoryItemDto {
  @ApiProperty({ example: 'user', enum: ['user', 'assistant', 'system'] })
  @IsString()
  role: string;

  @ApiProperty({ example: 'Quy định về bảo vệ rừng đặc dụng là gì?' })
  @IsString()
  content: string;
}

export class SendMessageDto {
  @ApiProperty({
    description: "User's question or message regarding forestry law",
    example: 'Quy định về bảo vệ rừng đặc dụng là gì?',
  })
  @IsNotEmpty()
  @IsString()
  message: string;

  @ApiPropertyOptional({
    description: 'Unique Conversation Session ID (UUID)',
    example: 'd3b07384-d113-4632-b7e6-7649d2146e29',
  })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({
    description: 'Optional recent chat history turns for conversational context',
    type: [ChatHistoryItemDto],
  })
  @IsOptional()
  @IsArray()
  history?: ChatHistoryItemDto[];
}
