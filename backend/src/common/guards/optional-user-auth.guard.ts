import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
// [v1.1] Khóa API chưa phát hành: không dùng ApiKeyService và api-key.util.
// import { ApiKeyService } from '../../modules/api-key/api-key.service';
// import { extractApiKeyFromHeader, isValidApiKeyFormat } from '../utils/api-key.util';
import { extractSessionToken, verifySessionToken } from '../security/session-token.util';
import { isSessionRevoked } from '../security/session-revocation.util';
// import { AiQuotaException } from '../exceptions/ai-quota.exception'; // [v1.1] Khóa API chưa phát hành
// import { API_KEY_NOT_ALLOWED_MESSAGE } from './user-auth.guard'; // [v1.1] Khóa API chưa phát hành

/**
 * Không bắt buộc đăng nhập: có phiên hợp lệ thì gắn request.user, không có thì chạy như khách.
 * [v1.1] Khóa API chưa phát hành: chỉ đọc JWT, không đọc khóa API. Khi phát hành: bỏ comment nhánh khóa API và constructor.
 */
@Injectable()
export class OptionalUserAuthGuard implements CanActivate {
  protected readonly allowApiKey: boolean = false;

  // constructor(private readonly apiKeyService: ApiKeyService) {} // [v1.1] Khóa API chưa phát hành

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // [v1.1] Khóa API chưa phát hành: guard không đọc khóa API. Bật lại khi phát hành:
    // // 1. Khóa API: chỉ nhận ở chatbot.
    // const apiKey = extractApiKeyFromHeader(request.headers);
    // if (apiKey && !this.allowApiKey) {
    //   throw AiQuotaException.apiKeyNotAllowed(API_KEY_NOT_ALLOWED_MESSAGE);
    // }
    // if (apiKey && isValidApiKeyFormat(apiKey)) {
    //   try {
    //     const validation = await this.apiKeyService.verifyApiKey(apiKey);
    //     if (validation.isValid && validation.keyRecord) {
    //       // Chỉ nhận khóa khi xác định được tài khoản sở hữu developerId (bảng Developers).
    //       const owner = await this.apiKeyService.resolveKeyOwner(validation.keyRecord);
    //       if (owner) {
    //         request.apiKey = validation.keyRecord;
    //         request.user = { id: owner.id, username: owner.username, role: owner.role, isApiKey: true };
    //         return true;
    //       }
    //     }
    //   } catch {
    //     // Ignore API key errors for optional auth
    //   }
    // }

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
 * [v1.1] Khóa API chưa phát hành: chỉ đọc JWT như OptionalUserAuthGuard. Khi phát hành: allowApiKey = true và bỏ comment nhánh khóa API.
 */
@Injectable()
export class OptionalChatbotAuthGuard extends OptionalUserAuthGuard {
  protected readonly allowApiKey: boolean = false; // true khi phát hành khóa API
}
