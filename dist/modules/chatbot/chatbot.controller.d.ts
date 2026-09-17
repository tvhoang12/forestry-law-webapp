import { ChatbotService } from './chatbot.service';
import { SendMessageDto } from './dto/send-message.dto';
import { CreateSessionDto, UpdateSessionDto } from './dto/session.dto';
import { RequestWithApiKey } from '../../common/interfaces/api-key.interface';
export declare class ChatbotController {
    private readonly chatbotService;
    constructor(chatbotService: ChatbotService);
    getHealth(): Promise<{
        ok: boolean;
        geminiConfigured: boolean;
        aiServiceConnected: boolean;
        aiServiceUrl: string;
        milvusConnected: boolean;
        neo4jConnected: boolean;
        redisConnected: boolean;
        hybridRagActive: boolean;
        fallbackJsonReady: boolean;
        jsonLawEntriesLoaded: number;
        mode: string;
    }>;
    getUserSessions(req: RequestWithApiKey & {
        user?: {
            id: number;
        };
    }): Promise<any[]>;
    createSession(dto: CreateSessionDto, req: RequestWithApiKey & {
        user?: {
            id: number;
        };
    }): Promise<{
        id: `${string}-${string}-${string}-${string}-${string}`;
        userId: number;
        title: string;
        createdAt: Date;
        updatedAt: Date;
        messageCount: number;
    }>;
    getSessionDetails(sessionId: string, req: RequestWithApiKey & {
        user?: {
            id: number;
        };
    }): Promise<any>;
    deleteSession(sessionId: string, req: RequestWithApiKey & {
        user?: {
            id: number;
        };
    }): Promise<boolean>;
    updateSessionTitle(sessionId: string, dto: UpdateSessionDto, req: RequestWithApiKey & {
        user?: {
            id: number;
        };
    }): Promise<boolean>;
    sendMessage(dto: SendMessageDto, req: RequestWithApiKey & {
        user?: {
            id: number;
        };
    }): Promise<{
        response: string;
        sessionId: string;
        userTier: "free" | "paid";
        references: string[];
        apiKeyUsed: boolean;
        retrievalMethod: any;
        authenticatedDeveloperId: string;
        authenticatedKeyPrefix: string;
        quota: {
            plan: string;
            dailyLimit: string | number;
            usedToday: number;
            remaining: string | number;
        };
        rewrittenQuery?: undefined;
    } | {
        response: string;
        sessionId: string;
        userTier: "free" | "paid";
        references: string[];
        rewrittenQuery: string;
        apiKeyUsed: boolean;
        retrievalMethod: string;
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
