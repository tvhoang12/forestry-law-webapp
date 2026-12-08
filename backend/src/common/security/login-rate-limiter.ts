import { HttpStatus } from '@nestjs/common';
import { formatWaitVi, httpError } from '../utils/http-error.util';

/** Giới hạn số lần đăng nhập sai cho POST /api/user/login và POST /api/auth/signin */

export const LOGIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_MAX_FAILURES_PER_ACCOUNT_IP = 5;
export const LOGIN_MAX_FAILURES_PER_IP = 20;
export const LOGIN_LIMITER_MAX_KEYS = 50_000;
export const LOGIN_RATE_LIMITED = 'LOGIN_RATE_LIMITED';
const SWEEP_INTERVAL_MS = 60 * 1000;

interface Bucket {
  /** Thời điểm các lần sai còn trong cửa sổ, tăng dần */
  failures: number[];
  /** Số lượt đang chờ kết quả kiểm tra mật khẩu */
  pending: number;
}

/** Chuẩn hóa chuỗi đăng nhập: bỏ khoảng trắng, chữ thường; số điện thoại 0xxxxxxxxx viết như +84xxxxxxxxx */
export function normalizeLoginAccount(value: string): string {
  const text = String(value ?? '').trim().toLowerCase();
  return /^0\d{9}$/.test(text) ? `+84${text.slice(1)}` : text;
}

/** Một lượt đăng nhập đang giữ chỗ trong bộ đếm */
export class LoginAttempt {
  private readonly held: Array<{ key: string; account: boolean }> = [];
  private settled = false;

  constructor(
    private readonly limiter: LoginRateLimiter,
    private readonly ip: string,
  ) {}

  hold(key: string, account: boolean): void {
    this.held.push({ key, account });
  }

  /** Gắn tài khoản cho lượt này; tài khoản đã sai quá 5 lần từ IP này thì ném 429 */
  bindAccount(account: string): void {
    if (this.settled) return;
    this.limiter.reserve(this, LoginRateLimiter.accountKey(account, this.ip), LOGIN_MAX_FAILURES_PER_ACCOUNT_IP, true);
  }

  /** Đăng nhập sai: ghi một lần sai vào mọi bộ đếm của lượt này */
  fail(): void {
    this.settle((bucket) => {
      bucket.failures.push(this.limiter.timestamp());
    });
  }

  /** Đăng nhập đúng: xóa bộ đếm (tài khoản, IP); bộ đếm IP giữ nguyên */
  succeed(): void {
    this.settle((bucket, account) => {
      if (account) bucket.failures = [];
    });
  }

  /** Lượt dừng vì lỗi khác (ví dụ cơ sở dữ liệu): trả chỗ, không tính là lần sai */
  release(): void {
    this.settle(() => undefined);
  }

  private settle(apply: (bucket: Bucket, account: boolean) => void): void {
    if (this.settled) return;
    this.settled = true;
    for (const { key, account } of this.held) {
      const bucket = this.limiter.bucket(key);
      if (!bucket) continue;
      bucket.pending = Math.max(0, bucket.pending - 1);
      apply(bucket, account);
    }
  }
}

export class LoginRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private lastSweep = 0;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly maxKeys: number = LOGIN_LIMITER_MAX_KEYS,
  ) {}

  static ipKey(ip: string): string {
    return `ip:${ip}`;
  }

  static accountKey(account: string, ip: string): string {
    return `account:${normalizeLoginAccount(account)}|ip:${ip}`;
  }

  /** Bắt đầu một lượt đăng nhập từ IP; IP đã sai quá 20 lần trong 15 phút thì ném 429 */
  begin(ip: string): LoginAttempt {
    this.sweepIfDue();
    const attempt = new LoginAttempt(this, ip);
    this.reserve(attempt, LoginRateLimiter.ipKey(ip), LOGIN_MAX_FAILURES_PER_IP, false);
    return attempt;
  }

  /** Số khóa đang giữ (cho kiểm thử và giám sát) */
  size(): number {
    return this.buckets.size;
  }

  timestamp(): number {
    return this.now();
  }

  bucket(key: string): Bucket | undefined {
    return this.buckets.get(key);
  }

  reserve(attempt: LoginAttempt, key: string, limit: number, account: boolean): void {
    const now = this.now();
    let bucket = this.buckets.get(key);
    if (bucket) {
      this.prune(bucket, now);
    } else {
      if (this.buckets.size >= this.maxKeys) this.evict(now);
      bucket = { failures: [], pending: 0 };
      this.buckets.set(key, bucket);
    }

    const used = bucket.failures.length + bucket.pending;
    if (used >= limit) {
      const mustExpire = used - limit + 1;
      const waitMs =
        mustExpire <= bucket.failures.length
          ? bucket.failures[mustExpire - 1] + LOGIN_FAILURE_WINDOW_MS - now
          : 1000;
      const retryAfterSeconds = Math.max(1, Math.ceil(waitMs / 1000));
      throw httpError(
        HttpStatus.TOO_MANY_REQUESTS,
        LOGIN_RATE_LIMITED,
        account
          ? `Tài khoản này đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${formatWaitVi(retryAfterSeconds)}.`
          : `Có quá nhiều lần đăng nhập sai từ địa chỉ của bạn. Vui lòng thử lại sau ${formatWaitVi(retryAfterSeconds)}.`,
        { retryAfterSeconds },
      );
    }
    bucket.pending += 1;
    attempt.hold(key, account);
  }

  private prune(bucket: Bucket, now: number): void {
    const cutoff = now - LOGIN_FAILURE_WINDOW_MS;
    let drop = 0;
    while (drop < bucket.failures.length && bucket.failures[drop] <= cutoff) drop += 1;
    if (drop > 0) bucket.failures.splice(0, drop);
  }

  private sweepIfDue(): void {
    const now = this.now();
    if (now - this.lastSweep < SWEEP_INTERVAL_MS) return;
    this.lastSweep = now;
    this.sweep(now);
  }

  /** Xóa khóa không còn lần sai nào trong cửa sổ và không có lượt đang xử lý */
  private sweep(now: number): void {
    for (const [key, bucket] of this.buckets) {
      this.prune(bucket, now);
      if (bucket.failures.length === 0 && bucket.pending === 0) this.buckets.delete(key);
    }
  }

  /** Đầy: dọn khóa hết hạn, còn đầy thì bỏ khóa cũ nhất (thứ tự thêm vào Map) không có lượt đang xử lý */
  private evict(now: number): void {
    this.sweep(now);
    for (const [key, bucket] of this.buckets) {
      if (this.buckets.size < this.maxKeys) break;
      if (bucket.pending === 0) this.buckets.delete(key);
    }
  }
}

/** Bộ đếm dùng chung cho toàn backend (UserService.login) */
export const loginRateLimiter = new LoginRateLimiter();
