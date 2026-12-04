import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';
import { AiQuotaException } from '../exceptions/ai-quota.exception';
import { extractSessionToken, verifySessionToken } from '../security/session-token.util';

@Injectable()
export class UserAuthGuard implements CanActivate {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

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
      // Request chạy dưới quyền tài khoản sở hữu developerId (bảng Developers), không suy ra từ chuỗi developerId.
      const owner = await this.apiKeyService.resolveKeyOwner(validation.keyRecord);
      if (!owner) {
        throw AiQuotaException.unauthenticated('developerId của khóa API không còn hợp lệ.');
      }
      request.apiKey = validation.keyRecord;
      request.user = { id: owner.id, username: owner.username, role: owner.role, isApiKey: true };
      return true;
    }

    // 2. JWT của người dùng website: header Authorization: Bearer <jwt> nếu có, nếu không thì cookie fl_jwt.
    const jwtToken = extractSessionToken(request.headers);
    if (jwtToken) {
      try {
        request.user = verifySessionToken(jwtToken);
        return true;
      } catch {
        throw AiQuotaException.unauthenticated('Token JWT không hợp lệ hoặc đã hết hạn.');
      }
    }

    throw AiQuotaException.unauthenticated('Authentication is required. Provide a valid JWT or API key.');
  }
}
