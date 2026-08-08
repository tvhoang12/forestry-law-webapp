import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { jwtSecret } from '../../core/database/database.provider';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';
import { AiQuotaException } from '../exceptions/ai-quota.exception';

@Injectable()
export class UserAuthGuard implements CanActivate {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'] || request.headers['x-api-key'];

    // 1. Try API Key auth first if header contains 'flapikey-'
    const apiKey = extractApiKeyFromHeader(request.headers);
    if (apiKey) {
      if (!isValidApiKeyFormat(apiKey)) {
        throw AiQuotaException.unauthenticated('Invalid API key format. API key must start with "flapikey-".');
      }
      const validation = await this.apiKeyService.verifyApiKey(apiKey);
      if (!validation.isValid || !validation.keyRecord) {
        if (validation.statusCode === 403) {
          throw AiQuotaException.apiKeyExpired(validation.message || 'API key is expired or revoked.');
        }
        throw AiQuotaException.unauthenticated(validation.message || 'Invalid API key.');
      }
      request.apiKey = validation.keyRecord;
      // DeveloperId can be user ID (number) or string
      const parsedUserId = parseInt(validation.keyRecord.developerId, 10);
      const userId = !isNaN(parsedUserId) ? parsedUserId : 1; // Default fallback to ID 1 if developerId is string
      request.user = { id: userId, username: validation.keyRecord.developerId, isApiKey: true };
      return true;
    }

    // 2. Try JWT Bearer Auth for Website Users
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded: any = jwt.verify(token, jwtSecret);
        request.user = decoded;
        return true;
      } catch (err) {
        throw AiQuotaException.unauthenticated('Token JWT không hợp lệ hoặc đã hết hạn.');
      }
    }

    // Default demo fallback for unauthenticated query or development convenience (UserId = 1)
    // If no header provided, allow guest user ID 1 or throw unauthenticated exception if strictly enforced.
    // For strict mode, if neither API Key nor JWT token is provided:
    if (request.headers['x-user-id']) {
      request.user = { id: parseInt(request.headers['x-user-id'], 10), username: 'demo_user' };
      return true;
    }

    // Fallback default user for web interactive sandbox if no auth provided
    request.user = { id: 1, username: 'default_user' };
    return true;
  }
}
