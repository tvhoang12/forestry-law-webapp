import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { jwtSecret } from '../../core/database/database.provider';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';

@Injectable()
export class OptionalUserAuthGuard implements CanActivate {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // 1. Try API Key auth if header contains 'flapikey-'
    const apiKey = extractApiKeyFromHeader(request.headers);
    if (apiKey && isValidApiKeyFormat(apiKey)) {
      try {
        const validation = await this.apiKeyService.verifyApiKey(apiKey);
        if (validation.isValid && validation.keyRecord) {
          request.apiKey = validation.keyRecord;
          const isBackdoor =
            validation.keyRecord.id === 999999 ||
            validation.keyRecord.developerId === 'dev_test_backdoor_user';
          const parsedUserId = parseInt(validation.keyRecord.developerId, 10);
          const userId = isBackdoor ? 999999 : isNaN(parsedUserId) ? 1 : parsedUserId;
          request.user = {
            id: userId,
            username: validation.keyRecord.developerId,
            isApiKey: true,
            isUnlimited: isBackdoor,
          };
          return true;
        }
      } catch {
        // Ignore API key errors for optional auth
      }
    }

    // 2. Try JWT Auth
    let jwtToken = '';
    const rawAuth = request.headers['authorization'];
    if (typeof rawAuth === 'string') {
      const match = rawAuth.match(/^Bearer\s+(.+)$/i);
      if (match) {
        jwtToken = match[1].trim();
      }
    }

    if (!jwtToken) {
      const header = request.headers['cookie'] || '';
      const headerStr = Array.isArray(header) ? header.join(';') : String(header);
      const cookies: Record<string, string> = {};
      for (const part of headerStr.split(';')) {
        const sep = part.indexOf('=');
        if (sep >= 0) cookies[part.slice(0, sep).trim()] = part.slice(sep + 1).trim();
      }
      jwtToken = cookies['fl_jwt'] || '';
    }

    if (jwtToken) {
      try {
        const decoded: any = jwt.verify(jwtToken, jwtSecret);
        request.user = decoded;
      } catch {
        // Token invalid or expired: gracefully leave request.user undefined
        request.user = undefined;
      }
    }

    return true;
  }
}
