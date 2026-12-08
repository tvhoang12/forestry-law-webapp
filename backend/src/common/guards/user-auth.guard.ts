import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AiQuotaException } from '../exceptions/ai-quota.exception';
import { extractSessionToken, verifySessionToken } from '../security/session-token.util';
import { isSessionRevoked, SESSION_REVOKED_MESSAGE } from '../security/session-revocation.util';

export const API_KEY_NOT_ALLOWED_MESSAGE =
  'Khóa API chỉ dùng cho chatbot (/api/chatbot). Endpoint này cần đăng nhập bằng tài khoản (cookie fl_jwt hoặc Bearer JWT).';

/** Bắt buộc đăng nhập bằng phiên của người dùng (Bearer JWT hoặc cookie fl_jwt) */
@Injectable()
export class UserAuthGuard implements CanActivate {
  protected readonly allowApiKey: boolean = false;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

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

/** Bắt buộc đăng nhập; endpoint của chatbot */
@Injectable()
export class ChatbotAuthGuard extends UserAuthGuard {
  protected readonly allowApiKey: boolean = false;
}
