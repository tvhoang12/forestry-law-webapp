import * as crypto from 'crypto';
import { promisify } from 'util';

const pbkdf2 = promisify(crypto.pbkdf2);

/**
 * Băm mật khẩu bằng PBKDF2-HMAC-SHA512.
 *
 * Định dạng lưu trong cột Users.password:
 *   pbkdf2_sha512$<số vòng>$<salt hex>$<hash hex>
 * Số vòng nằm trong chuỗi băm, nên có thể tăng số vòng về sau mà mật khẩu cũ vẫn kiểm tra được.
 *
 * Định dạng cũ (trước khi sửa lỗi B8) là `<salt hex>:<hash hex>` với 1.000 vòng. Mật khẩu cũ vẫn
 * đăng nhập được; khi đúng, verifyPassword báo needsRehash để bên gọi băm lại theo số vòng mới.
 *
 * Salt được dùng nguyên chuỗi hex làm đầu vào PBKDF2 (giống định dạng cũ và create-admin.sh).
 * Tính băm chạy bất đồng bộ (crypto.pbkdf2) để không chặn event loop trong ~0,2 giây mỗi lần.
 */

/** Số vòng hiện hành, theo khuyến nghị OWASP (Password Storage Cheat Sheet) cho PBKDF2-HMAC-SHA512. */
export const PASSWORD_HASH_ITERATIONS = 210_000;

const PREFIX = 'pbkdf2_sha512';
const DIGEST = 'sha512';
const KEY_LENGTH = 64;
const SALT_BYTES = 16;
const LEGACY_ITERATIONS = 1000;
/** Chặn chuỗi băm bị sửa tay với số vòng quá lớn làm treo CPU. */
const MAX_ITERATIONS = 10_000_000;

const HEX = /^[0-9a-f]+$/i;

interface ParsedHash {
  iterations: number;
  salt: string;
  hash: Buffer;
}

function parseStoredHash(stored: string | null | undefined): ParsedHash | null {
  if (typeof stored !== 'string' || stored.length === 0) return null;

  if (stored.startsWith(`${PREFIX}$`)) {
    const parts = stored.split('$');
    if (parts.length !== 4) return null;
    const [, iterationText, salt, hashHex] = parts;
    const iterations = Number(iterationText);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > MAX_ITERATIONS) return null;
    if (!HEX.test(salt) || !HEX.test(hashHex) || hashHex.length !== KEY_LENGTH * 2) return null;
    return { iterations, salt, hash: Buffer.from(hashHex, 'hex') };
  }

  const legacy = stored.split(':');
  if (legacy.length === 2 && HEX.test(legacy[0]) && HEX.test(legacy[1]) && legacy[1].length === KEY_LENGTH * 2) {
    return { iterations: LEGACY_ITERATIONS, salt: legacy[0], hash: Buffer.from(legacy[1], 'hex') };
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const hash = await pbkdf2(password, salt, PASSWORD_HASH_ITERATIONS, KEY_LENGTH, DIGEST);
  return `${PREFIX}$${PASSWORD_HASH_ITERATIONS}$${salt}$${hash.toString('hex')}`;
}

export interface PasswordCheck {
  /** Mật khẩu khớp chuỗi băm đã lưu. */
  valid: boolean;
  /** Mật khẩu khớp nhưng chuỗi băm dùng định dạng cũ hoặc ít vòng hơn hiện hành: nên băm lại. */
  needsRehash: boolean;
}

/** So mật khẩu với chuỗi băm đã lưu bằng phép so sánh thời gian hằng (crypto.timingSafeEqual). */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<PasswordCheck> {
  const parsed = parseStoredHash(stored);
  if (!parsed) return { valid: false, needsRehash: false };
  const computed = await pbkdf2(password, parsed.salt, parsed.iterations, parsed.hash.length, DIGEST);
  const valid = computed.length === parsed.hash.length && crypto.timingSafeEqual(computed, parsed.hash);
  return {
    valid,
    needsRehash: valid && (!stored!.startsWith(`${PREFIX}$`) || parsed.iterations < PASSWORD_HASH_ITERATIONS),
  };
}
