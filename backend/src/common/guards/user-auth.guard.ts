import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
// [v1.1] Khóa API chưa phát hành: không dùng ApiKeyService và api-key.util.
// import { ApiKeyService } from '../../modules/api-key/api-key.service';
// import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';
import { AiQuotaException } from '../exceptions/ai-quota.exception';
import { extractSessionToken, verifySessionToken } from '../security/session-token.util';
import { isSessionRevoked, SESSION_REVOKED_MESSAGE } from '../security/session-revocation.util';

export const API_KEY_NOT_ALLOWED_MESSAGE =
  'Khóa API chỉ dùng cho chatbot (/api/chatbot). Endpoint này cần đăng nhập bằng tài khoản (cookie fl_jwt hoặc Bearer JWT).';

/**
 * Bắt buộc đăng nhập bằng phiên của người dùng (Bearer JWT hoặc cookie fl_jwt).
 *
 * [v1.1] Khóa API chưa phát hành: chỉ nhận JWT. Khóa API không được đọc; header Authorization: Bearer flapikey-... được coi là
 * JWT sai (401). Khi phát hành: bỏ comment nhánh khóa API và constructor, nạp lại ApiKeyModule.
 */
@Injectable()
export class UserAuthGuard implements CanActivate {
  protected readonly allowApiKey: boolean = false;

  // constructor(private readonly apiKeyService: ApiKeyService) {} // [v1.1] Khóa API chưa phát hành

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // [v1.1] Khóa API chưa phát hành: guard không đọc khóa API (X-API-Key, Bearer flapikey-...). Bật lại khi phát hành:
    // // 1. Khóa API (header có 'flapikey-' hoặc X-API-Key): chỉ nhận ở chatbot.
    // const apiKey = extractApiKeyFromHeader(request.headers);
    // if (apiKey) {
    //   if (!this.allowApiKey) {
    //     throw AiQuotaException.apiKeyNotAllowed(API_KEY_NOT_ALLOWED_MESSAGE);
    //   }
    //   if (!isValidApiKeyFormat(apiKey)) {
    //     throw AiQuotaException.unauthenticated('Invalid API key format. API key must start with "flapikey-".');
    //   }
    //   const validation = await this.apiKeyService.verifyApiKey(apiKey);
    //   if (!validation.isValid || !validation.keyRecord) {
    //     if (validation.statusCode === 403) {
    //       throw AiQuotaException.apiKeyExpired(validation.message || 'API key is expired or revoked.');
    //     }
    //     throw AiQuotaException.unauthenticated(validation.message || 'Invalid API key.');
    //   }
    //   // Request chạy dưới quyền tài khoản sở hữu developerId (bảng Developers), không suy ra từ chuỗi developerId.
    //   const owner = await this.apiKeyService.resolveKeyOwner(validation.keyRecord);
    //   if (!owner) {
    //     throw AiQuotaException.unauthenticated('developerId của khóa API không còn hợp lệ.');
    //   }
    //   request.apiKey = validation.keyRecord;
    //   request.user = { id: owner.id, username: owner.username, role: owner.role, isApiKey: true };
    //   return true;
    // }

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

    throw AiQuotaException.unauthenticated('Authentication is required. Provide a valid JWT.');
  }
}

/**
 * Bắt buộc đăng nhập; endpoint của chatbot.
 * [v1.1] Khóa API chưa phát hành: chỉ nhận JWT như UserAuthGuard. Khi phát hành: allowApiKey = true và bỏ comment nhánh khóa API.
 */
@Injectable()
export class ChatbotAuthGuard extends UserAuthGuard {
  protected readonly allowApiKey: boolean = false; // true khi phát hành khóa API
}
