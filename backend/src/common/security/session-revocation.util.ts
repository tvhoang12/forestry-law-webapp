import { HttpStatus } from '@nestjs/common';
import { poolPromise, sql } from '../../core/database/database.provider';
import { httpError } from '../utils/http-error.util';

/** Thu hồi JWT phiên khi đăng xuất */

export const SESSION_REVOKED_MESSAGE = 'Phiên đăng nhập đã đăng xuất. Vui lòng đăng nhập lại.';

/** `jti` hợp lệ: UUID dạng chuẩn do crypto.randomUUID() sinh ra */
export const SESSION_JTI_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function requirePool() {
  const pool = await poolPromise;
  if (!pool) {
    throw httpError(HttpStatus.INTERNAL_SERVER_ERROR, 'DB_UNAVAILABLE', 'Không thể kết nối đến cơ sở dữ liệu.');
  }
  return pool;
}

/** true nếu phiên có `jti` này đã đăng xuất */
export async function isSessionRevoked(jti: string): Promise<boolean> {
  const pool = await requirePool();
  const result = await pool
    .request()
    .input('jti', sql.VarChar, jti)
    .query('SELECT 1 AS revoked FROM `RevokedSessions` WHERE `jti` = @jti LIMIT 1');
  return (result?.recordset?.length ?? 0) > 0;
}

/** Ghi phiên vào danh sách thu hồi (gọi lại cho cùng phiên không lỗi), rồi xóa các dòng đã hết hạn */
export async function revokeSession(session: { jti: string; userId: number; expiresAtUnix: number }): Promise<void> {
  const pool = await requirePool();
  await pool
    .request()
    .input('jti', sql.VarChar, session.jti)
    .input('userId', sql.Int, session.userId)
    .input('exp', sql.BigInt, session.expiresAtUnix)
    .query(
      'INSERT INTO `RevokedSessions` (`jti`, `userId`, `expiresAt`, `revokedAt`) ' +
        'VALUES (@jti, @userId, FROM_UNIXTIME(@exp), NOW()) ' +
        'ON DUPLICATE KEY UPDATE `jti` = `jti`',
    );
  await pool.request().query('DELETE FROM `RevokedSessions` WHERE `expiresAt` < NOW() LIMIT 1000');
}
