import { SendMessageDto } from './dto/send-message.dto';
import { ApiKeyRecord } from '../../common/interfaces/api-key.interface';
export declare class ChatbotService {
    sendMessage(dto: SendMessageDto, authenticatedKey?: ApiKeyRecord): Promise<{
        response: string;
        apiKeyUsed: boolean;
        authenticatedDeveloperId: string;
        authenticatedKeyPrefix: string;
    }>;
}
