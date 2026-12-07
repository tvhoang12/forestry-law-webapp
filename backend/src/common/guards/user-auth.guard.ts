import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';
import { AiQuotaException } from '../exceptions/ai-quota.exception';
import { extractSessionToken, verifySessionToken } from '../security/session-token.util';
import { isSessionRevoked, SESSION_REVOKED_MESSAGE } from '../security/session-revocation.util';

export const API_KEY_NOT_ALLOWED_MESSAGE =
  'Khóa API chỉ dùng cho chatbot (/api/chatbot). Endpoint này cần đăng nhập bằng tài khoản (cookie fl_jwt hoặc Bearer JWT).';

/**
 * Bắt buộc đăng nhập bằng phiên của người dùng (Bearer JWT hoặc cookie fl_jwt).
 *
 * Khóa API chỉ dùng cho chatbot (xem admin.util.ts): request gửi khóa API (X-API-Key hoặc
 * Authorization: Bearer flapikey-...) tới endpoint dùng guard này nhận 403 API_KEY_NOT_ALLOWED, kể cả
 * khi khóa hợp lệ. Endpoint của chatbot dùng ChatbotAuthGuard để nhận khóa API.
 */
@Injectable()
export class UserAuthGuard implements CanActivate {
  protected readonly allowApiKey: boolean = false;

  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // 1. Khóa API (header có 'flapikey-' hoặc X-API-Key): chỉ nhận ở chatbot.
    const apiKey = extractApiKeyFromHeader(request.headers);
    if (apiKey) {
      if (!this.allowApiKey) {
        throw AiQuotaException.apiKeyNotAllowed(API_KEY_NOT_ALLOWED_MESSAGE);
      }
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
    // Phiên đã đăng xuất (jti trong RevokedSessions) bị từ chối; lỗi cơ sở dữ liệu ném nguyên (500).
    const jwtToken = extractSessionToken(request.headers);
    if (jwtToken) {
      let claims;
      try {
        claims = verifySessionToken(jwtToken);
      } catch {
        throw AiQuotaException.unauthenticated('Token JWT không hợp lệ hoặc đã hết hạn.');
      }
      if (await isSessionRevoked(claims.jti)) {
        throw AiQuotaException.unauthenticated(SESSION_REVOKED_MESSAGE);
      }
      request.user = claims;
      return true;
    }

    throw AiQuotaException.unauthenticated('Authentication is required. Provide a valid JWT or API key.');
  }
}

/**
 * Bắt buộc đăng nhập; endpoint của chatbot.
 * [v1.1] Khóa API chưa phát hành: khóa API bị từ chối (403 API_KEY_NOT_ALLOWED) như mọi endpoint khác. Bật lại: allowApiKey = true.
 */
@Injectable()
export class ChatbotAuthGuard extends UserAuthGuard {
  protected readonly allowApiKey: boolean = false; // true khi phát hành khóa API
}
