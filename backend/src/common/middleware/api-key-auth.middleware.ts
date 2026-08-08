import { Injectable, NestMiddleware, HttpStatus } from '@nestjs/common';
import { Response, NextFunction } from 'express';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';
import { RequestWithApiKey } from '../interfaces/api-key.interface';

@Injectable()
export class ApiKeyAuthMiddleware implements NestMiddleware {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async use(req: RequestWithApiKey, res: Response, next: NextFunction) {
    // 1. Execution Order Requirement: Execute API key validation FIRST before parsing request body / payload validation / downstream logic.
    const rawKey = extractApiKeyFromHeader(req.headers);

    // 2. Reject if API key is missing
    if (!rawKey) {
      return res.status(HttpStatus.UNAUTHORIZED).json({
        error: {
          code: HttpStatus.UNAUTHORIZED,
          message: 'API key is missing. Please provide a valid API key starting with "flapikey-" in Authorization (Bearer flapikey-...) or X-API-Key header.',
          status: 'UNAUTHENTICATED',
          details: [{ reason: 'MISSING_API_KEY', domain: 'forestry-law-ai' }],
        },
      });
    }

    // 3. Reject if API key format is malformed (must start strictly with prefix 'flapikey-')
    if (!isValidApiKeyFormat(rawKey)) {
      return res.status(HttpStatus.UNAUTHORIZED).json({
        error: {
          code: HttpStatus.UNAUTHORIZED,
          message: 'Invalid API key format. API key must strictly start with prefix "flapikey-".',
          status: 'UNAUTHENTICATED',
          details: [{ reason: 'INVALID_API_KEY_FORMAT', domain: 'forestry-law-ai' }],
        },
      });
    }

    // 4. Verify API key status against database/cache
    const validation = await this.apiKeyService.verifyApiKey(rawKey);

    if (!validation.isValid || !validation.keyRecord) {
      const statusCode = validation.statusCode || HttpStatus.UNAUTHORIZED;
      const isExpired = validation.message?.toLowerCase().includes('expired');
      return res.status(statusCode).json({
        error: {
          code: statusCode,
          message: validation.message || 'Authentication failed.',
          status: statusCode === HttpStatus.FORBIDDEN ? 'PERMISSION_DENIED' : 'UNAUTHENTICATED',
          details: [{ reason: isExpired ? 'API_KEY_EXPIRED' : 'INVALID_API_KEY', domain: 'forestry-law-ai' }],
        },
      });
    }

    // 5. Attach authenticated key details to request object
    req.apiKey = validation.keyRecord;

    // 6. Log API key usage asynchronously (non-blocking)
    const endpoint = req.originalUrl || req.url;
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket?.remoteAddress || '';
    const userAgent = (req.headers['user-agent'] as string) || '';
    this.apiKeyService.logApiKeyUsage(validation.keyRecord.id, endpoint, ipAddress, userAgent, 200).catch(() => {});

    // Pass through to downstream handlers
    next();
  }
}
