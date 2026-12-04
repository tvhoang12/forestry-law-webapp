import { HttpException, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { formatWaitVi, httpError } from '../utils/http-error.util';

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
 * - Mỗi địa chỉ email nhận tối đa 5 mã trong 24 giờ cho mỗi luồng (đăng ký, quên mật khẩu, đổi email),
 *   tính cả phát mã mới lẫn gửi lại. Quá thì trả HTTP 429 với code OTP_DAILY_LIMIT và retryAfterSeconds.
 *   Mã gửi mail thất bại không bị tính (bên gọi gọi discard hoặc refundLastDelivery).
 * - So sánh mã bằng crypto.timingSafeEqual.
 *
 * Mã và bộ đếm nằm chung một bản ghi trong bộ nhớ của tiến trình backend (chạy một instance theo
 * docker-compose.yml). Mỗi thao tác kiểm tra và tăng bộ đếm chạy đồng bộ, không xen await, nên
 * nhiều request song song không vượt được giới hạn 10 lần. Khởi động lại backend làm mất cả mã lẫn
 * bộ đếm, nên không thể tiếp tục đoán một mã cũ; người dùng yêu cầu mã mới. Nếu sau này chạy nhiều
 * instance thì phải chuyển kho này sang Redis với thao tác nguyên tử. Mã hết hạn và nhật ký gửi mã quá
 * 24 giờ được dọn định kỳ (tối đa mỗi phút một lần, khi có mã mới được phát).
 */

export const VERIFICATION_CODE_MAX_ATTEMPTS = 10;
export const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000;
export const VERIFICATION_CODE_RESEND_COOLDOWN_MS = 60 * 1000;
export const VERIFICATION_CODE_DAILY_LIMIT = 5;
export const VERIFICATION_CODE_DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000;

export type VerificationPurpose = 'register' | 'forgot' | 'change-email';

export const VerificationErrorCode = {
  NOT_FOUND: 'OTP_NOT_FOUND',
  EXPIRED: 'OTP_EXPIRED',
  INVALID: 'OTP_INVALID',
  ATTEMPTS_EXCEEDED: 'OTP_ATTEMPTS_EXCEEDED',
  RESEND_TOO_SOON: 'OTP_RESEND_TOO_SOON',
  NOT_VERIFIED: 'OTP_NOT_VERIFIED',
  DAILY_LIMIT: 'OTP_DAILY_LIMIT',
} as const;

interface Entry<T> {
  code: string;
  issuedAt: number;
  expiresAt: number;
  failedAttempts: number;
  verified: boolean;
  /** Địa chỉ email nhận mã của lượt này (dùng cho giới hạn số mã mỗi ngày). */
  recipient: string;
  data: T;
}

function verificationError(
  status: HttpStatus,
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
): HttpException {
  return httpError(status, code, message, extra);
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
  /** `${purpose}:${email}` -> thời điểm các mã đã gửi trong 24 giờ qua, tăng dần. */
  private readonly deliveries = new Map<string, number[]>();
  private lastSweep = 0;

  constructor(private readonly now: () => number = () => Date.now()) {}

  private key(purpose: VerificationPurpose, subject: string): string {
    return `${purpose}:${subject}`;
  }

  private deliveryKey(purpose: VerificationPurpose, recipient: string): string {
    return `${purpose}:${recipient.trim().toLowerCase()}`;
  }

  /** Các lần gửi mã còn trong cửa sổ 24 giờ (đã bỏ lần cũ hơn). */
  private recentDeliveries(purpose: VerificationPurpose, recipient: string): number[] {
    const key = this.deliveryKey(purpose, recipient);
    const log = this.deliveries.get(key);
    if (!log) return [];
    const cutoff = this.now() - VERIFICATION_CODE_DAILY_WINDOW_MS;
    let drop = 0;
    while (drop < log.length && log[drop] <= cutoff) drop += 1;
    if (drop > 0) log.splice(0, drop);
    if (log.length === 0) this.deliveries.delete(key);
    return log;
  }

  /** Email đã nhận đủ 5 mã của luồng này trong 24 giờ qua thì ném 429 OTP_DAILY_LIMIT. */
  private assertDailyLimit(purpose: VerificationPurpose, recipient: string): void {
    const log = this.recentDeliveries(purpose, recipient);
    if (log.length < VERIFICATION_CODE_DAILY_LIMIT) return;
    const oldestCounted = log[log.length - VERIFICATION_CODE_DAILY_LIMIT];
    const seconds = Math.max(1, Math.ceil((oldestCounted + VERIFICATION_CODE_DAILY_WINDOW_MS - this.now()) / 1000));
    throw verificationError(
      HttpStatus.TOO_MANY_REQUESTS,
      VerificationErrorCode.DAILY_LIMIT,
      `Địa chỉ email này đã nhận ${VERIFICATION_CODE_DAILY_LIMIT} mã xác thực trong 24 giờ qua. Vui lòng thử lại sau ${formatWaitVi(seconds)}.`,
      { retryAfterSeconds: seconds },
    );
  }

  private recordDelivery(purpose: VerificationPurpose, recipient: string): void {
    const key = this.deliveryKey(purpose, recipient);
    const log = this.deliveries.get(key);
    if (log) log.push(this.now());
    else this.deliveries.set(key, [this.now()]);
  }

  /** Bỏ lần gửi gần nhất khỏi giới hạn trong ngày (mail chứa mã đó không gửi được). */
  private refund(purpose: VerificationPurpose, recipient: string): void {
    const key = this.deliveryKey(purpose, recipient);
    const log = this.deliveries.get(key);
    if (!log) return;
    log.pop();
    if (log.length === 0) this.deliveries.delete(key);
  }

  /** Dọn mã đã hết hạn và nhật ký gửi mã quá 24 giờ, tối đa mỗi phút một lần. */
  private sweepIfDue(): void {
    const now = this.now();
    if (now - this.lastSweep < SWEEP_INTERVAL_MS) return;
    this.lastSweep = now;
    for (const [key, entry] of this.entries) {
      if (now > entry.expiresAt) this.entries.delete(key);
    }
    const cutoff = now - VERIFICATION_CODE_DAILY_WINDOW_MS;
    for (const [key, log] of this.deliveries) {
      if (log.length === 0 || log[log.length - 1] <= cutoff) this.deliveries.delete(key);
    }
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
   * `recipient` là email nhận mã (mặc định chính là `subject`, đúng với đăng ký và quên mật khẩu);
   * email này đã nhận đủ 5 mã của luồng trong 24 giờ thì ném 429 OTP_DAILY_LIMIT.
   */
  issue<T>(purpose: VerificationPurpose, subject: string, data: T, recipient: string = subject): string {
    this.sweepIfDue();
    const key = this.key(purpose, subject);
    this.assertDailyLimit(purpose, recipient);
    this.assertCooldown(this.entries.get(key));
    const now = this.now();
    const code = generateCode();
    this.entries.set(key, {
      code,
      issuedAt: now,
      expiresAt: now + VERIFICATION_CODE_TTL_MS,
      failedAttempts: 0,
      verified: false,
      recipient,
      data,
    });
    this.recordDelivery(purpose, recipient);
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
    this.assertDailyLimit(purpose, entry.recipient);
    this.assertCooldown(entry);
    const now = this.now();
    entry.code = generateCode();
    entry.issuedAt = now;
    entry.expiresAt = now + VERIFICATION_CODE_TTL_MS;
    entry.verified = false;
    this.recordDelivery(purpose, entry.recipient);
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

  /**
   * Mail chứa mã vừa phát (issue) không gửi được: hủy lượt và không tính mã đó vào giới hạn trong ngày,
   * vì người dùng chưa nhận được mã nào.
   */
  discard(purpose: VerificationPurpose, subject: string): void {
    const key = this.key(purpose, subject);
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.refund(purpose, entry.recipient);
  }

  /**
   * Mail chứa mã gửi lại (reissue) không gửi được: giữ lượt, không tính mã đó vào giới hạn trong ngày.
   */
  refundLastDelivery(purpose: VerificationPurpose, subject: string): void {
    const entry = this.entries.get(this.key(purpose, subject));
    if (entry) this.refund(purpose, entry.recipient);
  }
}

/** Kho dùng chung cho toàn backend (UserService và UserInfoService). */
export const verificationCodes = new VerificationCodeStore();

/** Chỉ trả mã trong response khi chạy môi trường phát triển được khai báo rõ ràng. */
export function devCodeForResponse(code: string): string | undefined {
  return process.env.NODE_ENV === 'development' ? code : undefined;
}
