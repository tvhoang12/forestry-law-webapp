import { HttpException, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';

/**
 * Mã xác minh 6 chữ số gửi qua email cho ba luồng: đăng ký, quên mật khẩu, đổi email.
 *
 * Quy tắc:
 * - Mã sinh bằng crypto.randomInt (bộ sinh số ngẫu nhiên an toàn mật mã), sống 10 phút.
 * - Mỗi lượt xác minh được nhập sai tối đa 10 lần. Lần sai thứ 10 hủy luôn mã và trả HTTP 429 với
 *   code OTP_ATTEMPTS_EXCEEDED; frontend đưa người dùng về trang bắt đầu luồng (trang đăng nhập với
 *   đăng ký và quên mật khẩu), không cho nhập tiếp. Muốn tiếp tục phải bắt đầu lượt mới, và lượt
 *   mới nhận một mã mới.
 * - Gửi lại mã trong cùng lượt thì đổi mã nhưng giữ bộ đếm số lần sai, để gửi lại không mở thêm
 *   lượt đoán. Giữa hai lần phát mã cho cùng một đối tượng phải cách nhau ít nhất 60 giây.
 * - So sánh mã bằng crypto.timingSafeEqual.
 *
 * Mã và bộ đếm nằm chung một bản ghi trong bộ nhớ của tiến trình backend (chạy một instance theo
 * docker-compose.yml). Mỗi thao tác kiểm tra và tăng bộ đếm chạy đồng bộ, không xen await, nên
 * nhiều request song song không vượt được giới hạn 10 lần. Khởi động lại backend làm mất cả mã lẫn
 * bộ đếm, nên không thể tiếp tục đoán một mã cũ; người dùng yêu cầu mã mới. Nếu sau này chạy nhiều
 * instance thì phải chuyển kho này sang Redis với thao tác nguyên tử.
 */

export const VERIFICATION_CODE_MAX_ATTEMPTS = 10;
export const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000;
export const VERIFICATION_CODE_RESEND_COOLDOWN_MS = 60 * 1000;

export type VerificationPurpose = 'register' | 'forgot' | 'change-email';

export const VerificationErrorCode = {
  NOT_FOUND: 'OTP_NOT_FOUND',
  EXPIRED: 'OTP_EXPIRED',
  INVALID: 'OTP_INVALID',
  ATTEMPTS_EXCEEDED: 'OTP_ATTEMPTS_EXCEEDED',
  RESEND_TOO_SOON: 'OTP_RESEND_TOO_SOON',
  NOT_VERIFIED: 'OTP_NOT_VERIFIED',
} as const;

interface Entry<T> {
  code: string;
  issuedAt: number;
  expiresAt: number;
  failedAttempts: number;
  verified: boolean;
  data: T;
}

function verificationError(status: HttpStatus, code: string, message: string, extra: Record<string, unknown> = {}) {
  return new HttpException(
    {
      statusCode: status,
      error: status === HttpStatus.TOO_MANY_REQUESTS ? 'Too Many Requests' : 'Bad Request',
      code,
      message,
      ...extra,
    },
    status,
  );
}

function generateCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function codesMatch(expected: string, provided: unknown): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(String(provided ?? '').trim());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export class VerificationCodeStore {
  private readonly entries = new Map<string, Entry<unknown>>();

  constructor(private readonly now: () => number = Date.now) {}

  private key(purpose: VerificationPurpose, subject: string): string {
    return `${purpose}:${subject}`;
  }

  private assertCooldown(entry: Entry<unknown> | undefined): void {
    if (!entry) return;
    const waitMs = entry.issuedAt + VERIFICATION_CODE_RESEND_COOLDOWN_MS - this.now();
    if (waitMs > 0) {
      const seconds = Math.ceil(waitMs / 1000);
      throw verificationError(
        HttpStatus.TOO_MANY_REQUESTS,
        VerificationErrorCode.RESEND_TOO_SOON,
        `Vui lòng đợi ${seconds} giây trước khi yêu cầu mã xác thực mới.`,
        { retryAfterSeconds: seconds },
      );
    }
  }

  /**
   * Phát mã cho một lượt xác minh mới. Mã cũ của cùng đối tượng (nếu có) bị hủy và bộ đếm về 0.
   */
  issue<T>(purpose: VerificationPurpose, subject: string, data: T): string {
    const key = this.key(purpose, subject);
    this.assertCooldown(this.entries.get(key));
    const now = this.now();
    const code = generateCode();
    this.entries.set(key, {
      code,
      issuedAt: now,
      expiresAt: now + VERIFICATION_CODE_TTL_MS,
      failedAttempts: 0,
      verified: false,
      data,
    });
    return code;
  }

  /**
   * Gửi lại mã trong cùng lượt: sinh mã mới, giữ dữ liệu của lượt và bộ đếm số lần sai.
   * Không có lượt đang chờ (chưa bắt đầu, đã dùng xong, hoặc đã bị hủy do sai quá 10 lần) thì báo lỗi.
   */
  reissue<T>(purpose: VerificationPurpose, subject: string): { code: string; data: T } {
    const entry = this.entries.get(this.key(purpose, subject)) as Entry<T> | undefined;
    if (!entry) {
      throw verificationError(
        HttpStatus.BAD_REQUEST,
        VerificationErrorCode.NOT_FOUND,
        'Không có yêu cầu xác thực nào đang chờ. Vui lòng bắt đầu lại để nhận mã mới.',
      );
    }
    this.assertCooldown(entry);
    const now = this.now();
    entry.code = generateCode();
    entry.issuedAt = now;
    entry.expiresAt = now + VERIFICATION_CODE_TTL_MS;
    entry.verified = false;
    return { code: entry.code, data: entry.data };
  }

  /**
   * Kiểm tra mã. Đúng thì trả dữ liệu của lượt (mã vẫn còn, bên gọi tự consume hoặc markVerified).
   * Sai thì tăng bộ đếm; lần sai thứ 10 hủy mã và ném 429 OTP_ATTEMPTS_EXCEEDED.
   */
  verify<T>(purpose: VerificationPurpose, subject: string, code: string, options: { requireVerified?: boolean } = {}): T {
    const key = this.key(purpose, subject);
    const entry = this.entries.get(key) as Entry<T> | undefined;
    if (!entry) {
      throw verificationError(
        HttpStatus.BAD_REQUEST,
        VerificationErrorCode.NOT_FOUND,
        'Mã xác thực không tồn tại hoặc đã hết hạn. Vui lòng bắt đầu lại để nhận mã mới.',
      );
    }
    if (this.now() > entry.expiresAt) {
      this.entries.delete(key);
      throw verificationError(
        HttpStatus.BAD_REQUEST,
        VerificationErrorCode.EXPIRED,
        'Mã xác thực đã hết hạn. Vui lòng yêu cầu mã mới.',
      );
    }
    if (options.requireVerified && !entry.verified) {
      throw verificationError(
        HttpStatus.BAD_REQUEST,
        VerificationErrorCode.NOT_VERIFIED,
        'Yêu cầu chưa qua bước xác thực mã. Vui lòng nhập mã xác thực trước.',
      );
    }
    if (!codesMatch(entry.code, code)) {
      entry.failedAttempts += 1;
      const remaining = VERIFICATION_CODE_MAX_ATTEMPTS - entry.failedAttempts;
      if (remaining <= 0) {
        this.entries.delete(key);
        throw verificationError(
          HttpStatus.TOO_MANY_REQUESTS,
          VerificationErrorCode.ATTEMPTS_EXCEEDED,
          `Bạn đã nhập sai mã ${VERIFICATION_CODE_MAX_ATTEMPTS} lần. Mã cũ đã bị hủy; vui lòng bắt đầu lại để nhận mã mới.`,
        );
      }
      throw verificationError(
        HttpStatus.BAD_REQUEST,
        VerificationErrorCode.INVALID,
        `Mã xác thực không chính xác. Bạn còn ${remaining} lần thử.`,
        { remainingAttempts: remaining },
      );
    }
    return entry.data;
  }

  /** Đánh dấu lượt đã xác minh đúng mã và đặt thời hạn cho bước kế tiếp (ví dụ đặt mật khẩu mới). */
  markVerified(purpose: VerificationPurpose, subject: string, validForMs: number): void {
    const entry = this.entries.get(this.key(purpose, subject));
    if (!entry) {
      throw verificationError(HttpStatus.BAD_REQUEST, VerificationErrorCode.NOT_FOUND, 'Mã xác thực không tồn tại.');
    }
    entry.verified = true;
    entry.expiresAt = this.now() + validForMs;
  }

  /** Kết thúc lượt: xóa mã. */
  consume(purpose: VerificationPurpose, subject: string): void {
    this.entries.delete(this.key(purpose, subject));
  }
}

/** Kho dùng chung cho toàn backend (UserService và UserInfoService). */
export const verificationCodes = new VerificationCodeStore();

/** Chỉ trả mã trong response khi chạy môi trường phát triển được khai báo rõ ràng. */
export function devCodeForResponse(code: string): string | undefined {
  return process.env.NODE_ENV === 'development' ? code : undefined;
}
