import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { extractSessionToken, verifySessionToken } from '../security/session-token.util';
import { isSessionRevoked } from '../security/session-revocation.util';

/** Không bắt buộc đăng nhập: có phiên hợp lệ thì gắn request.user, không có thì chạy như khách */
@Injectable()
export class OptionalUserAuthGuard implements CanActivate {
  protected readonly allowApiKey: boolean = false;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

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

/** Không bắt buộc đăng nhập; endpoint của chatbot */
@Injectable()
export class OptionalChatbotAuthGuard extends OptionalUserAuthGuard {
  protected readonly allowApiKey: boolean = false;
}
