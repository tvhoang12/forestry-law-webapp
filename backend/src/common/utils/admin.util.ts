/**
 * Nhận diện quản trị viên: một nguồn duy nhất cho toàn bộ backend.
 *
 * Hệ thống chỉ có một tài khoản quản trị, cố định bằng biến môi trường ADMIN_USER_ID.
 * Một người dùng là quản trị viên khi cả hai điều kiện đúng:
 *   1. id trùng ADMIN_USER_ID;
 *   2. vai trò (cột Users.role, hoặc trường role trong JWT do server ký) là 'admin'.
 * Request xác thực bằng khóa API không bao giờ mang quyền quản trị, kể cả khi
 * developer của khóa thuộc tài khoản quản trị: khóa API chỉ dùng cho chatbot.
 *
 * Không so sánh id với hằng số (ví dụ `userId === 1`) ở bất kỳ chỗ nào khác.
 */
export function getAdminUserId(): number | null {
  const adminId = Number(process.env.ADMIN_USER_ID);
  return Number.isInteger(adminId) && adminId > 0 ? adminId : null;
}

export interface AdminCheckSubject {
  id?: number | string | null;
  role?: string | null;
  isApiKey?: boolean;
}

export function isAdminUser(user?: AdminCheckSubject | null): boolean {
  const adminId = getAdminUserId();
  if (adminId === null || !user || user.isApiKey) return false;
  return Number(user.id) === adminId && user.role === 'admin';
}
