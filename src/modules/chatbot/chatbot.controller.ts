import { Controller, Post, Body, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { ChatbotService } from './chatbot.service';
import { SendMessageDto } from './dto/send-message.dto';
import { RequestWithApiKey } from '../../common/interfaces/api-key.interface';

@ApiTags('Chatbot')
@ApiHeader({
  name: 'X-API-Key',
  description: 'Developer Chatbot API Key starting with prefix "flapikey-"',
  required: false,
  example: 'flapikey-abc123def456789012345678901234567890123456789012',
})
@ApiHeader({
  name: 'Authorization',
  description: 'Bearer authentication with prefix "Bearer flapikey-"',
  required: false,
  example: 'Bearer flapikey-abc123def456789012345678901234567890123456789012',
})
@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  @Post('message')
  @ApiOperation({
    summary: 'Send message to Forestry Law Chatbot AI (Requires valid API key)',
    description:
      'Protected endpoint. Requests are intercepted and validated FIRST by ApiKeyAuthMiddleware. Must provide valid active API key starting with prefix "flapikey-".',
  })
  @ApiResponse({ status: 200, description: 'Chatbot AI response' })
  @ApiResponse({ status: 400, description: 'Invalid payload input' })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - API key missing or malformed prefix (does not start with "flapikey-")',
  })
  @ApiResponse({ status: 403, description: 'Forbidden - API key revoked or expired' })
  sendMessage(@Body() dto: SendMessageDto, @Req() req: RequestWithApiKey) {
    return this.chatbotService.sendMessage(dto, req.apiKey);
  }
}
