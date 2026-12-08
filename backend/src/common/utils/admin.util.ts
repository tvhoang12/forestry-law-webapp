/** Nhận diện quản trị viên: một nguồn duy nhất cho toàn bộ backend */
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
