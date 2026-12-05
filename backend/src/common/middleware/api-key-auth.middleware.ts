import { Injectable, NestMiddleware, HttpStatus } from '@nestjs/common';
import { Response, NextFunction } from 'express';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';
import { RequestWithApiKey } from '../interfaces/api-key.interface';

@Injectable()
export class ApiKeyAuthMiddleware implements NestMiddleware {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async use(req: RequestWithApiKey, res: Response, next: NextFunction) {
    // 1. Health check is a public endpoint
    const url = req.originalUrl || req.url || '';
    if (url.includes('/chatbot/health') || req.path?.endsWith('/health')) {
      return next();
    }

    const rawKey = extractApiKeyFromHeader(req.headers);

    // 2. If API key is provided, enforce strict format & database verification
    if (rawKey) {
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

      // 6. Ghi log dùng khóa khi response đã gửi xong, với mã HTTP thật (trước đây luôn ghi 200 vì ghi trước
      // khi request được xử lý). Ghi log không chặn request.
      const endpoint = req.originalUrl || req.url;
      // req.ip (trust proxy = 1): IP do nginx ghi, client không tự khai được qua X-Forwarded-For.
      const ipAddress = String(req.ip || req.socket?.remoteAddress || '');
      const userAgent = (req.headers['user-agent'] as string) || '';
      const keyId = validation.keyRecord.id;
      // 'close' phát cả khi client ngắt giữa chừng; khi đó ghi 499 (quy ước của nginx: client đóng kết nối).
      res.once('close', () => {
        const statusCode = res.writableFinished ? res.statusCode : 499;
        this.apiKeyService.logApiKeyUsage(keyId, endpoint, ipAddress, userAgent, statusCode).catch(() => {});
      });

      return next();
    }

    // 7. If no API key is provided, pass through to downstream UserAuthGuard / Controller
    next();
  }
}
