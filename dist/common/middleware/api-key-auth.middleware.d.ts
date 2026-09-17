import { NestMiddleware } from '@nestjs/common';
import { Response, NextFunction } from 'express';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
import { RequestWithApiKey } from '../interfaces/api-key.interface';
export declare class ApiKeyAuthMiddleware implements NestMiddleware {
    private readonly apiKeyService;
    constructor(apiKeyService: ApiKeyService);
    use(req: RequestWithApiKey, res: Response, next: NextFunction): Promise<void | Response<any, Record<string, any>>>;
}
