import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ApiKeyService } from '../../modules/api-key/api-key.service';
import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';
import { extractSessionToken, verifySessionToken } from '../security/session-token.util';
import { isSessionRevoked } from '../security/session-revocation.util';
import { AiQuotaException } from '../exceptions/ai-quota.exception';
import { API_KEY_NOT_ALLOWED_MESSAGE } from './user-auth.guard';

/**
 * Không bắt buộc đăng nhập: có phiên hợp lệ thì gắn request.user, không có thì chạy như khách.
 * Khóa API chỉ dùng cho chatbot: request gửi khóa API tới endpoint dùng guard này nhận 403
 * API_KEY_NOT_ALLOWED (không lặng lẽ coi như khách). Chatbot dùng OptionalChatbotAuthGuard.
 */
@Injectable()
export class OptionalUserAuthGuard implements CanActivate {
  protected readonly allowApiKey: boolean = false;

  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // 1. Khóa API: chỉ nhận ở chatbot.
    const apiKey = extractApiKeyFromHeader(request.headers);
    if (apiKey && !this.allowApiKey) {
      throw AiQuotaException.apiKeyNotAllowed(API_KEY_NOT_ALLOWED_MESSAGE);
    }
    if (apiKey && isValidApiKeyFormat(apiKey)) {
      try {
        const validation = await this.apiKeyService.verifyApiKey(apiKey);
        if (validation.isValid && validation.keyRecord) {
          // Chỉ nhận khóa khi xác định được tài khoản sở hữu developerId (bảng Developers).
          const owner = await this.apiKeyService.resolveKeyOwner(validation.keyRecord);
          if (owner) {
            request.apiKey = validation.keyRecord;
            request.user = { id: owner.id, username: owner.username, role: owner.role, isApiKey: true };
            return true;
          }
        }
      } catch {
        // Ignore API key errors for optional auth
      }
    }

    // 2. JWT: header Authorization: Bearer <jwt> nếu có, nếu không thì cookie fl_jwt.
    // Token sai, hết hạn hoặc đã đăng xuất: chạy như khách. Lỗi cơ sở dữ liệu khi kiểm tra đăng xuất
    // thì ném nguyên (500), không lặng lẽ hạ người dùng đã đăng nhập xuống khách.
    const jwtToken = extractSessionToken(request.headers);
    if (jwtToken) {
      let claims;
      try {
        claims = verifySessionToken(jwtToken);
      } catch {
        claims = undefined;
      }
      request.user = claims && !(await isSessionRevoked(claims.jti)) ? claims : undefined;
    }

    return true;
  }
}

/**
 * Không bắt buộc đăng nhập; endpoint của chatbot.
 * [v1.1] Khóa API chưa phát hành: khóa API bị từ chối như mọi endpoint khác. Bật lại: allowApiKey = true.
 */
@Injectable()
export class OptionalChatbotAuthGuard extends OptionalUserAuthGuard {
  protected readonly allowApiKey: boolean = false; // true khi phát hành khóa API
}
