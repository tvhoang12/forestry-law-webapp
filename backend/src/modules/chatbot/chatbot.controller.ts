import { Controller, Post, Get, Delete, Patch, Param, Body, Req, UseGuards, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader, ApiBody } from '@nestjs/swagger';
import { ChatbotService } from './chatbot.service';
import { SendMessageDto } from './dto/send-message.dto';
import { CreateSessionDto, UpdateSessionDto } from './dto/session.dto';
import { RequestWithApiKey } from '../../common/interfaces/api-key.interface';
import { ChatbotAuthGuard } from '../../common/guards/user-auth.guard';
import { OptionalChatbotAuthGuard } from '../../common/guards/optional-user-auth.guard';
import { isAdminUser } from '../../common/utils/admin.util';

type ChatRequest = RequestWithApiKey & { user?: { id: number; role?: string; isApiKey?: boolean } };

@ApiTags('Chatbot')
// [v1.1] Khóa API chưa phát hành: bỏ mô tả header X-API-Key và Bearer flapikey- khỏi Swagger.
// @ApiHeader({
//   name: 'X-API-Key',
//   description: 'Khóa API của developer, tiền tố "flapikey-". Khóa do quản trị viên tạo cho developerId có trong bảng Developers.',
//   required: false,
// })
@ApiHeader({
  name: 'Authorization',
  description: 'Bearer authentication: "Bearer <JWT>"',
  required: false,
})
@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  @Get('health')
  @ApiOperation({
    summary: 'Trạng thái dịch vụ AI của chatbot (và Milvus, Neo4j, Redis)',
    description:
      'ok = dịch vụ AI (AI_SERVICE_URL/health) báo healthy. Dịch vụ AI là đường trả lời duy nhất; ' +
      'backend không có đường trả lời dự phòng.',
  })
  @ApiResponse({ status: 200, description: 'AI Health and connection readiness status' })
  getHealth() {
    return this.chatbotService.getHealth();
  }

  @Get('sessions')
  @UseGuards(OptionalChatbotAuthGuard)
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
  @UseGuards(ChatbotAuthGuard)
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
  @UseGuards(ChatbotAuthGuard)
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
  @UseGuards(ChatbotAuthGuard)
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
  @UseGuards(ChatbotAuthGuard)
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
  @UseGuards(ChatbotAuthGuard)
  @ApiOperation({
    summary: 'Send message to Forestry Law Chatbot AI (Multi-Agent & Tiered Memory)',
    description:
      'Cần đăng nhập bằng JWT của người dùng web hoặc khóa API của developer.',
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
      followUpInSession: {
        summary: '2. Câu hỏi nối tiếp trong cùng phiên',
        description:
          'Gửi sau câu hỏi 1 với sessionId mà câu hỏi 1 trả về. Máy chủ đọc 10 tin nhắn gần nhất của phiên ' +
          'làm ngữ cảnh; không cần gửi history.',
        value: {
          message: 'Làm sao để được Nhà nước giao rừng hoặc cho thuê rừng?',
          sessionId: '14ed9f59-a6f3-4f6f-9868-c4cda649b456',
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Chatbot AI response with usage quota info' })
  @ApiResponse({ status: 400, description: 'Invalid payload input' })
  @ApiResponse({ status: 401, description: 'Unauthorized - Missing or invalid authentication' })
  @ApiResponse({ status: 403, description: 'Forbidden - Subscription or API key expired (SUBSCRIPTION_EXPIRED / API_KEY_EXPIRED)' })
  @ApiResponse({ status: 429, description: 'Too Many Requests - Daily query quota exceeded (RESOURCE_EXHAUSTED)' })
  @ApiResponse({
    status: 500,
    description:
      'CHAT_PERSIST_FAILED: AI đã trả lời nhưng không lưu được câu trả lời / ghi nhận token; giao dịch rollback, ' +
      'câu trả lời bị hủy và không trừ token',
  })
  @ApiResponse({ status: 502, description: 'AI service or its LLM server returned an error; no fallback answer is produced' })
  @ApiResponse({
    status: 503,
    description:
      'AI service is unreachable, hoặc CHAT_PERSIST_FAILED: không lưu được câu hỏi nên chưa gọi AI và không trừ token',
  })
  @ApiResponse({ status: 504, description: 'AI service did not answer within AI_SERVICE_TIMEOUT' })
  sendMessage(
    @Body() dto: SendMessageDto,
    @Req() req: RequestWithApiKey & { user?: { id: number; role?: string } },
  ) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    return this.chatbotService.sendMessage(
      dto,
      undefined, // [v1.1] Khóa API chưa phát hành: không có khóa API (trước đây: req.apiKey)
      Number(req.user.id),
      req.user?.role,
    );
  }
}

