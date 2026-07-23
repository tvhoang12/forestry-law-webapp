import { ChatbotService } from './chatbot.service';
import { SendMessageDto } from './dto/send-message.dto';
import { RequestWithApiKey } from '../../common/interfaces/api-key.interface';
export declare class ChatbotController {
    private readonly chatbotService;
    constructor(chatbotService: ChatbotService);
    sendMessage(dto: SendMessageDto, req: RequestWithApiKey): Promise<{
        response: string;
        apiKeyUsed: boolean;
        authenticatedDeveloperId: string;
        authenticatedKeyPrefix: string;
    }>;
}
