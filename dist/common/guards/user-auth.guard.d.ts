import { CanActivate, ExecutionContext } from '@nestjs/common';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
export declare class UserAuthGuard implements CanActivate {
    private readonly apiKeyService;
    constructor(apiKeyService: ApiKeyService);
    canActivate(context: ExecutionContext): Promise<boolean>;
}
