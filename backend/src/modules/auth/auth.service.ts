import { HttpStatus, Injectable } from '@nestjs/common';
import { SigninDto } from './dto/signin.dto';
import { UserService } from '../user/user.service';
import { httpError } from '../../common/utils/http-error.util';
import {
  AuthErrorCode,
  revokeRequestSessions,
  verifyActiveSessionToken,
} from '../../common/security/session-token.util';

/** Đăng nhập, đăng xuất và đọc phiên */
@Injectable()
export class AuthService {
  constructor(private readonly userService: UserService) {}

  async signin(dto: SigninDto, clientIp: string) {
    return this.userService.login(
      {
        username: dto.username,
        password: dto.password,
      },
      clientIp,
    );
  }

  /** Đăng xuất: thu hồi JWT phiên trong request (xem revokeRequestSessions); controller xóa cookie sau đó */
  async signout(headers: Record<string, string | string[] | undefined>) {
    await revokeRequestSessions(headers);
    return this.userService.logout();
  }

  /** Phiên hiện tại từ JWT (cookie fl_jwt hoặc Bearer): trả { user } lấy từ bảng Users, không trả token */
  async getSession(token: string) {
    const claims = await verifyActiveSessionToken(token, { required: 'Không có phiên đăng nhập.' });
    const user = await this.userService.getSessionUser(claims.id);
    if (!user) {
      throw httpError(
        HttpStatus.UNAUTHORIZED,
        AuthErrorCode.ACCOUNT_NOT_FOUND,
        'Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.',
      );
    }
    return { user };
  }
}
