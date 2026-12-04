import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class ChatHistoryItemDto {
  @ApiProperty({ example: 'user', enum: ['user', 'assistant', 'system'] })
  @IsString()
  @IsIn(['user', 'assistant', 'system'])
  @MaxLength(20)
  role: string;

  @ApiProperty({ example: 'Quy định về bảo vệ rừng đặc dụng là gì?' })
  @IsString()
  @MaxLength(8000)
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
  @IsUUID()
  sessionId?: string;

  @ApiPropertyOptional({
    description:
      'Không dùng. Lịch sử hội thoại gửi cho AI luôn đọc từ phiên đã lưu trên máy chủ (sessionId); ' +
      'trường này chỉ còn được nhận để client cũ không bị lỗi 400.',
    type: [ChatHistoryItemDto],
    deprecated: true,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  history?: ChatHistoryItemDto[];
}
