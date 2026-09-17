import { ApiKeyService } from './api-key.service';
import { CreateApiKeyDto } from './dto/create-api-key.dto';
export declare class ApiKeyController {
    private readonly apiKeyService;
    constructor(apiKeyService: ApiKeyService);
    generateApiKey(dto: CreateApiKeyDto): Promise<{
        apiKey: string;
        record: Omit<import("../../common/interfaces/api-key.interface").ApiKeyRecord, "keyHash">;
    }>;
    listDeveloperApiKeys(developerId: string): Promise<Omit<import("../../common/interfaces/api-key.interface").ApiKeyRecord, "keyHash">[]>;
    revokeApiKey(id: number): Promise<import("../../common/interfaces/api-key.interface").ApiKeyRecord>;
    deleteApiKey(id: number): Promise<{
        success: boolean;
        message: string;
    }>;
    getUsageLogs(keyId?: number): Promise<any[]>;
}
