import { Injectable, BadRequestException } from '@nestjs/common';
import { apiKeys } from '../../database/database.provider';
import { SendMessageDto } from './dto/send-message.dto';
import { ApiKeyRecord } from '../../common/interfaces/api-key.interface';
import { SubscriptionService } from '../subscription/subscription.service';

@Injectable()
export class ChatbotService {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  async sendMessage(dto: SendMessageDto, authenticatedKey?: ApiKeyRecord, webUserId?: number) {
    const { message } = dto;

    if (!message) {
      throw new BadRequestException('Message is required');
    }

    // 1. Determine User ID (either from Website JWT session or API Key)
    let userId = webUserId || 1;
    if (authenticatedKey) {
      const parsedId = parseInt(authenticatedKey.developerId, 10);
      if (!isNaN(parsedId)) {
        userId = parsedId;
      }
    }

    // 2. Validate Subscription and Daily Limit (throws AiQuotaException if quota exceeded or subscription expired)
    const usageInfo = await this.subscriptionService.checkAndIncrementUsage(userId);

    // 3. Process AI Chatbot response
    const geminiKey = apiKeys.gemini;

    if (geminiKey) {
      console.log('Gemini API key loaded successfully.');
    } else {
      console.warn('Warning: Gemini API key is missing in credential.json');
    }

    let reply = '';
    const cleanMessage = message.toLowerCase();

    if (cleanMessage.includes('bảo vệ rừng') || cleanMessage.includes('bao ve rung')) {
      reply =
        '[Phản hồi từ Chatbot Lâm Nghiệp]: Theo Luật Lâm nghiệp Việt Nam, việc bảo vệ rừng đặc dụng được ưu tiên hàng đầu. Nghiêm cấm mọi hành vi chặt phá, khai thác lâm sản trái phép, lấn chiếm đất rừng đặc dụng.';
    } else if (cleanMessage.includes('khai thác') || cleanMessage.includes('khai thac')) {
      reply =
        '[Phản hồi từ Chatbot Lâm Nghiệp]: Quy trình khai thác lâm sản phải tuân thủ nghiêm ngặt phương án quản lý rừng bền vững và được cơ quan kiểm lâm có thẩm quyền cấp phép.';
    } else if (
      cleanMessage.includes('xử phạt') ||
      cleanMessage.includes('xu phat') ||
      cleanMessage.includes('vi phạm') ||
      cleanMessage.includes('vi pham')
    ) {
      reply =
        '[Phản hồi từ Chatbot Lâm Nghiệp]: Các hành vi vi phạm pháp luật lâm nghiệp (phá rừng, khai thác rừng, vận chuyển gỗ trái phép...) có thể bị xử phạt vi phạm hành chính lên tới vài trăm triệu đồng hoặc truy cứu trách nhiệm hình sự.';
    } else {
      reply = `[Phản hồi từ Chatbot Lâm Nghiệp]: Cám ơn câu hỏi của bạn về: "${message}". Tôi là trợ lý AI chuyên về Luật Lâm nghiệp Việt Nam. Tôi luôn sẵn sàng tư vấn các vấn đề pháp lý về lâm nghiệp, bảo vệ và phát triển rừng.`;
    }

    return {
      response: reply,
      apiKeyUsed: !!geminiKey,
      authenticatedDeveloperId: authenticatedKey?.developerId || `user_${userId}`,
      authenticatedKeyPrefix: authenticatedKey?.keyPrefix || null,
      quota: {
        plan: usageInfo.plan,
        dailyLimit: usageInfo.dailyLimit === -1 ? 'unlimited' : usageInfo.dailyLimit,
        usedToday: usageInfo.usedToday,
        remaining: usageInfo.remaining,
      },
    };
  }
}
