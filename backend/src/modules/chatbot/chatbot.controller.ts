import { Controller, Post, Get, Delete, Patch, Param, Body, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader, ApiBearerAuth } from '@nestjs/swagger';
import { ChatbotService } from './chatbot.service';
import { SendMessageDto } from './dto/send-message.dto';
import { CreateSessionDto, UpdateSessionDto } from './dto/session.dto';
import { RequestWithApiKey } from '../../common/interfaces/api-key.interface';
import { UserAuthGuard } from '../../common/guards/user-auth.guard';

@ApiTags('Chatbot')
@ApiHeader({
  name: 'X-API-Key',
  description: 'Developer Chatbot API Key starting with prefix "flapikey-" (Use backdoor test key for testing)',
  required: false,
  example: 'flapikey-test-backdoor-dev-key-1234567890',
})
@ApiHeader({
  name: 'Authorization',
  description: 'Bearer authentication with prefix "Bearer flapikey-" or JWT token',
  required: false,
  example: 'Bearer flapikey-test-backdoor-dev-key-1234567890',
})
@ApiHeader({
  name: 'x-user-id',
  description: 'Website User ID for web testing',
  required: false,
  example: '1',
})
@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  @Get('health')
  @ApiOperation({
    summary: 'Check Chatbot AI health and status (Gemini, Milvus, Neo4j, Local JSON Fallback)',
    description: 'Returns availability status for Gemini API Key, Milvus connection, Neo4j connection, and local JSON law entries.',
  })
  @ApiResponse({ status: 200, description: 'AI Health and connection readiness status' })
  getHealth() {
    return this.chatbotService.getHealth();
  }

  @Get('sessions')
  @UseGuards(UserAuthGuard)
  @ApiOperation({ summary: 'Get all chat sessions for the logged-in user' })
  @ApiResponse({ status: 200, description: 'List of chat sessions' })
  getUserSessions(@Req() req: RequestWithApiKey & { user?: { id: number } }) {
    const userId = req.user?.id || 1;
    return this.chatbotService.getUserSessions(userId);
  }

  @Post('sessions')
  @UseGuards(UserAuthGuard)
  @ApiOperation({ summary: 'Create a new chat session' })
  @ApiResponse({ status: 201, description: 'Created chat session' })
  createSession(
    @Body() dto: CreateSessionDto,
    @Req() req: RequestWithApiKey & { user?: { id: number } },
  ) {
    const userId = req.user?.id || 1;
    return this.chatbotService.createSession(userId, dto.title || 'Cuộc trò chuyện mới');
  }

  @Get('sessions/:id')
  @UseGuards(UserAuthGuard)
  @ApiOperation({ summary: 'Get details and full message history of a chat session' })
  @ApiResponse({ status: 200, description: 'Chat session details and messages' })
  getSessionDetails(
    @Param('id') sessionId: string,
    @Req() req: RequestWithApiKey & { user?: { id: number } },
  ) {
    const userId = req.user?.id || 1;
    return this.chatbotService.getSessionDetails(userId, sessionId);
  }

  @Delete('sessions/:id')
  @UseGuards(UserAuthGuard)
  @ApiOperation({ summary: 'Delete a chat session' })
  @ApiResponse({ status: 200, description: 'Chat session deleted successfully' })
  deleteSession(
    @Param('id') sessionId: string,
    @Req() req: RequestWithApiKey & { user?: { id: number } },
  ) {
    const userId = req.user?.id || 1;
    return this.chatbotService.deleteSession(userId, sessionId);
  }

  @Patch('sessions/:id')
  @UseGuards(UserAuthGuard)
  @ApiOperation({ summary: 'Update title of a chat session' })
  @ApiResponse({ status: 200, description: 'Chat session title updated' })
  updateSessionTitle(
    @Param('id') sessionId: string,
    @Body() dto: UpdateSessionDto,
    @Req() req: RequestWithApiKey & { user?: { id: number } },
  ) {
    const userId = req.user?.id || 1;
    return this.chatbotService.updateSessionTitle(userId, sessionId, dto.title || 'Cuộc trò chuyện mới');
  }

  @Post('message')
  @UseGuards(UserAuthGuard)
  @ApiOperation({
    summary: 'Send message to Forestry Law Chatbot AI (Multi-Agent & Tiered Memory)',
    description:
      'Protected endpoint supporting website users and the backdoor developer API key for testing.',
  })
  @ApiResponse({ status: 200, description: 'Chatbot AI response with usage quota info' })
  @ApiResponse({ status: 400, description: 'Invalid payload input' })
  @ApiResponse({ status: 401, description: 'Unauthorized - Missing or invalid authentication' })
  @ApiResponse({ status: 403, description: 'Forbidden - Subscription or API key expired (SUBSCRIPTION_EXPIRED / API_KEY_EXPIRED)' })
  @ApiResponse({ status: 429, description: 'Too Many Requests - Daily query quota exceeded (RESOURCE_EXHAUSTED)' })
  sendMessage(
    @Body() dto: SendMessageDto,
    @Req() req: RequestWithApiKey & { user?: { id: number } },
  ) {
    const headerUserId = req.headers['x-user-id'];
    const parsedUserId =
      typeof headerUserId === 'string' ? Number(headerUserId) : undefined;

    const webUserId =
      parsedUserId !== undefined && Number.isInteger(parsedUserId)
        ? parsedUserId
        : req.user?.id;

    return this.chatbotService.sendMessage(
      dto,
      req.apiKey, // Keeps the backdoor API-key flow
      webUserId,
    );
  }
}

