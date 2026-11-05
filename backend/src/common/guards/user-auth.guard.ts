import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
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
      // If backdoor key (id: 999999), preserve its master ID and unlimited flag
      const isBackdoor = validation.keyRecord.id === 999999 || validation.keyRecord.developerId === 'dev_test_backdoor_user';
      const parsedUserId = parseInt(validation.keyRecord.developerId, 10);
      if (!isBackdoor && isNaN(parsedUserId)) {
        throw AiQuotaException.unauthenticated('Invalid API key developer identifier.');
      }
      const userId = isBackdoor ? 999999 : parsedUserId;
      request.user = { id: userId, username: validation.keyRecord.developerId, isApiKey: true, isUnlimited: isBackdoor };
      return true;
    }

    // 2. Try JWT Auth for Website Users (Authorization Bearer header takes precedence, fallback to fl_jwt cookie)
    let jwtToken = '';
    const rawAuth = request.headers['authorization'];
    if (typeof rawAuth === 'string') {
      const match = rawAuth.match(/^Bearer\s+(.+)$/i);
      if (match) {
        jwtToken = match[1].trim();
      }
    }

    if (!jwtToken) {
      const cookies = this.parseCookies(request.headers['cookie']);
      jwtToken = cookies['fl_jwt'] || '';
    }

    if (jwtToken) {
      try {
        const decoded: any = jwt.verify(jwtToken, jwtSecret);
        request.user = decoded;
        return true;
      } catch (err) {
        throw AiQuotaException.unauthenticated('Token JWT không hợp lệ hoặc đã hết hạn.');
      }
    }

    throw AiQuotaException.unauthenticated('Authentication is required. Provide a valid JWT or API key.');
  }

  private parseCookies(header?: string): Record<string, string> {
    return (header || '').split(';').reduce<Record<string, string>>((cookies, part) => {
      const separator = part.indexOf('=');
      if (separator < 0) return cookies;
      const key = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      try {
        cookies[key] = decodeURIComponent(value);
      } catch {
        cookies[key] = value;
      }
      return cookies;
    }, {});
  }
}
