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

/** Tên gói được coi là trả phí khi chọn luồng đa tác tử đầy đủ của dịch vụ AI */
const PAID_PLAN_KEYWORDS = ['plus', 'pro', 'max', 'enterprise', 'unlimited', 'paid', 'admin'];

/**
 * Gói để dịch vụ AI chọn luồng xử lý: 'paid' chạy đủ Supervisor Agent, Contextual Query Rewriter
 * và Critic Agent; 'free' chạy luồng gọn hơn và chỉ tái cấu trúc truy vấn khi câu hỏi phụ thuộc
 * các lượt trước. Tài khoản có role 'admin' luôn là 'paid', kể cả khi không phải ADMIN_USER_ID,
 * để quản trị viên và người kiểm thử đi qua đúng luồng mà người dùng gói trả phí nhận được.
 */
export function resolveUserTier(
  plan: string | undefined,
  role: string | undefined,
  isAdmin: boolean,
): 'free' | 'paid' {
  if (isAdmin || (role || '').trim().toLowerCase() === 'admin') return 'paid';
  const planName = (plan || 'Free').toLowerCase();
  return PAID_PLAN_KEYWORDS.some((keyword) => planName.includes(keyword)) ? 'paid' : 'free';
}
