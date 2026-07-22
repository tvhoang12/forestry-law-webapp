import { SendMessageDto } from './dto/send-message.dto';
export declare class ChatbotService {
    sendMessage(dto: SendMessageDto): Promise<{
        response: string;
        apiKeyUsed: boolean;
    }>;
}
