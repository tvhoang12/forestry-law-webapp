import { Controller, Post, Get, Delete, Patch, Param, Body, Req, UseGuards, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader, ApiBody } from '@nestjs/swagger';
import { ChatbotService } from './chatbot.service';
import { SendMessageDto } from './dto/send-message.dto';
import { CreateSessionDto, UpdateSessionDto } from './dto/session.dto';
import { RequestWithApiKey } from '../../common/interfaces/api-key.interface';
import { UserAuthGuard } from '../../common/guards/user-auth.guard';
import { OptionalUserAuthGuard } from '../../common/guards/optional-user-auth.guard';
import { isAdminUser } from '../../common/utils/admin.util';

type ChatRequest = RequestWithApiKey & { user?: { id: number; role?: string; isApiKey?: boolean } };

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
  @UseGuards(OptionalUserAuthGuard)
  @ApiOperation({ summary: 'Get all chat sessions for the logged-in user' })
  @ApiResponse({ status: 200, description: 'List of chat sessions' })
  getUserSessions(@Req() req: RequestWithApiKey & { user?: { id: number } }) {
    if (!req.user?.id) {
      return [];
    }
    const userId = Number(req.user.id);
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
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    return this.chatbotService.createSession(userId, dto.title || 'Cuộc trò chuyện mới');
  }

  @Get('sessions/:id')
  @UseGuards(UserAuthGuard)
  @ApiOperation({ summary: 'Get details and full message history of a chat session' })
  @ApiResponse({ status: 200, description: 'Chat session details and messages' })
  getSessionDetails(
    @Param('id') sessionId: string,
    @Req() req: ChatRequest,
  ) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    return this.chatbotService.getSessionDetails(userId, sessionId, isAdminUser(req.user));
  }

  @Delete('sessions/:id')
  @UseGuards(UserAuthGuard)
  @ApiOperation({ summary: 'Delete a chat session' })
  @ApiResponse({ status: 200, description: 'Chat session deleted successfully' })
  deleteSession(
    @Param('id') sessionId: string,
    @Req() req: ChatRequest,
  ) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    return this.chatbotService.deleteSession(userId, sessionId, isAdminUser(req.user));
  }

  @Patch('sessions/:id')
  @UseGuards(UserAuthGuard)
  @ApiOperation({ summary: 'Update title of a chat session' })
  @ApiResponse({ status: 200, description: 'Chat session title updated' })
  updateSessionTitle(
    @Param('id') sessionId: string,
    @Body() dto: UpdateSessionDto,
    @Req() req: ChatRequest,
  ) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    return this.chatbotService.updateSessionTitle(userId, sessionId, dto.title || 'Cuộc trò chuyện mới', isAdminUser(req.user));
  }

  @Post('message')
  @UseGuards(UserAuthGuard)
  @ApiOperation({
    summary: 'Send message to Forestry Law Chatbot AI (Multi-Agent & Tiered Memory)',
    description:
      'Protected endpoint supporting website users and the backdoor developer API key for testing.',
  })
  @ApiBody({
    type: SendMessageDto,
    examples: {
      standalone: {
        summary: '1. Câu hỏi độc lập',
        value: {
          message: 'Trong trường hợp nào người dân được khai thác rừng lâm nghiệp?',
        },
      },
      followUpWithHistory: {
        summary: '2. Câu hỏi nối tiếp để kiểm tra ngữ cảnh',
        description: 'Gửi request này sau câu hỏi về trường hợp người dân được khai thác rừng.',
        value: {
          message: 'Làm sao để được Nhà nước giao rừng hoặc cho thuê rừng?',
          sessionId: '14ed9f59-a6f3-4f6f-9868-c4cda649b456',
          history: [
            {
              role: 'user',
              content: 'Trong trường hợp nào người dân được khai thác rừng lâm nghiệp?',
            },
            {
              role: 'assistant',
              content: 'Người dân có thể khai thác rừng theo điều kiện và hình thức được pháp luật lâm nghiệp quy định.',
            },
          ],
        },
      },
      followUpWithoutAssistantTurn: {
        summary: '3. Câu hỏi nối tiếp chỉ có lượt user trước đó',
        description: 'Dùng để so sánh với trường hợp history chỉ chứa câu hỏi trước.',
        value: {
          message: 'Vậy thủ tục hoặc điều kiện cụ thể là gì?',
          sessionId: '14ed9f59-a6f3-4f6f-9868-c4cda649b456',
          history: [
            {
              role: 'user',
              content: 'Trong trường hợp nào người dân được khai thác rừng lâm nghiệp?',
            },
          ],
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Chatbot AI response with usage quota info' })
  @ApiResponse({ status: 400, description: 'Invalid payload input' })
  @ApiResponse({ status: 401, description: 'Unauthorized - Missing or invalid authentication' })
  @ApiResponse({ status: 403, description: 'Forbidden - Subscription or API key expired (SUBSCRIPTION_EXPIRED / API_KEY_EXPIRED)' })
  @ApiResponse({ status: 429, description: 'Too Many Requests - Daily query quota exceeded (RESOURCE_EXHAUSTED)' })
  @ApiResponse({ status: 502, description: 'AI service or its LLM server returned an error; no fallback answer is produced' })
  @ApiResponse({ status: 503, description: 'AI service is unreachable' })
  @ApiResponse({ status: 504, description: 'AI service did not answer within AI_SERVICE_TIMEOUT' })
  sendMessage(
    @Body() dto: SendMessageDto,
    @Req() req: RequestWithApiKey & { user?: { id: number; role?: string } },
  ) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    return this.chatbotService.sendMessage(
      dto,
      req.apiKey, // Có khóa API thì request không mang quyền quản trị
      Number(req.user.id),
      req.user?.role,
    );
  }
}

