import { ChatbotService } from './chatbot.service';
import { SendMessageDto } from './dto/send-message.dto';
export declare class ChatbotController {
    private readonly chatbotService;
    constructor(chatbotService: ChatbotService);
    sendMessage(dto: SendMessageDto): Promise<{
        response: string;
        apiKeyUsed: boolean;
    }>;
}
