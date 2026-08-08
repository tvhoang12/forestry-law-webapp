import { SendMessageDto } from './dto/send-message.dto';
import { ApiKeyRecord } from '../../common/interfaces/api-key.interface';
import { SubscriptionService } from '../subscription/subscription.service';
export declare class ChatbotService {
    private readonly subscriptionService;
    private lawData;
    private lawDataLoaded;
    constructor(subscriptionService: SubscriptionService);
    private loadLawData;
    private retrieveRelevantContext;
    private callGeminiApi;
    sendMessage(dto: SendMessageDto, authenticatedKey?: ApiKeyRecord, webUserId?: number): Promise<{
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
