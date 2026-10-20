import { ApiKeyRecord, ApiKeyValidationResult } from '../../common/interfaces/api-key.interface';
import { CreateApiKeyDto } from './dto/create-api-key.dto';
export declare class ApiKeyService {
    private inMemoryCache;
    private tablesInitialized;
    constructor();
    private ensureTablesExist;
    generateApiKey(dto: CreateApiKeyDto): Promise<{
        apiKey: string;
        record: Omit<ApiKeyRecord, 'keyHash'>;
    }>;
    verifyApiKey(rawKey: string): Promise<ApiKeyValidationResult>;
    private updateLastUsedAt;
    revokeApiKey(id: number): Promise<ApiKeyRecord>;
    listDeveloperApiKeys(developerId: string): Promise<Omit<ApiKeyRecord, 'keyHash'>[]>;
    deleteApiKey(id: number): Promise<{
        success: boolean;
        message: string;
    }>;
    logApiKeyUsage(keyId: number, endpoint: string, ipAddress: string, userAgent: string, statusCode: number): Promise<void>;
    getUsageLogs(keyId?: number): Promise<any[]>;
}
