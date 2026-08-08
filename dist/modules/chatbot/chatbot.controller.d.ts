import { ChatbotService } from './chatbot.service';
import { SendMessageDto } from './dto/send-message.dto';
import { RequestWithApiKey } from '../../common/interfaces/api-key.interface';
export declare class ChatbotController {
    private readonly chatbotService;
    constructor(chatbotService: ChatbotService);
    sendMessage(dto: SendMessageDto, req: RequestWithApiKey & {
        user?: {
            id: number;
        };
    }): Promise<{
        response: string;
        apiKeyUsed: boolean;
        authenticatedDeveloperId: string;
        authenticatedKeyPrefix: string;
        quota: {
            plan: string;
            dailyLimit: string | number;
            usedToday: number;
            remaining: string | number;
        };
    }>;
}
