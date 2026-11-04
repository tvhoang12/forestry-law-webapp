import * as fs from 'fs';
import * as path from 'path';

/**
 * Bảng màu gradient trang nhã, chuyên nghiệp theo phong cách pháp luật & lâm nghiệp
 */
const AVATAR_GRADIENTS = [
  { start: '#1B4332', end: '#2D6A4F' }, // Deep Pine Green
  { start: '#065F46', end: '#047857' }, // Emerald Forest
  { start: '#1E3A8A', end: '#2563EB' }, // Royal Blue
  { start: '#1F2937', end: '#374151' }, // Sleek Slate
  { start: '#78350F', end: '#92400E' }, // Warm Timber
  { start: '#0F766E', end: '#0D9488' }, // Deep Teal
  { start: '#312E81', end: '#4F46E5' }, // Modern Indigo
];

/**
 * Trích xuất 2 ký tự đầu tiên từ Họ và Tên của người dùng
 */
export function getInitials(
  firstName?: string | null,
  lastName?: string | null,
  username?: string | null,
): string {
  const f = (firstName || '').trim();
  const l = (lastName || '').trim();

  if (f && l) {
    return (f[0] + l[0]).toUpperCase();
  }

  if (f) {
    const parts = f.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return f.slice(0, 2).toUpperCase();
  }

  if (l) {
    const parts = l.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return l.slice(0, 2).toUpperCase();
  }

  if (username) {
    const cleanUser = username.trim();
    if (cleanUser.length >= 2) {
      return cleanUser.slice(0, 2).toUpperCase();
    }
    return cleanUser.slice(0, 1).toUpperCase();
  }

  return 'FL'; // Mặc định: Forestry Law
}

/**
 * Kiểm tra xem một avatarUrl có phải là avatar tạm mặc định sinh tự động hay không
 */
export function isDefaultAvatarUrl(avatarUrl?: string | null): boolean {
  if (!avatarUrl || typeof avatarUrl !== 'string') return false;
  return avatarUrl.includes('avatar-default-');
}

/**
 * Xóa an toàn tệp ảnh vật lý trên đĩa server (chống path traversal)
 */
export function deletePhysicalAvatarFile(avatarUrl?: string | null): void {
  if (!avatarUrl || typeof avatarUrl !== 'string') return;

  // Chỉ xóa các file nằm trong thư mục uploads/avatars trên server
  const match = avatarUrl.match(/(?:\/api)?\/uploads\/avatars\/([^/?#]+)/);
  if (!match || !match[1]) return;

  const fileName = path.basename(match[1]); // An toàn tuyệt đối, loại bỏ đường dẫn tương đối
  const filePath = path.join(process.cwd(), 'uploads', 'avatars', fileName);

  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err: any) {
    console.warn(`[AvatarGenerator] Không thể xóa file avatar vật lý (${fileName}):`, err.message);
  }
}

/**
 * Sinh tệp ảnh SVG đại diện tạm thời (vector) lưu trực tiếp lên server
 * và trả về URL ảnh hợp lệ trên server (/api/uploads/avatars/...)
 */
export function generateDefaultAvatarSvg(
  userId: number,
  firstName?: string | null,
  lastName?: string | null,
  username?: string | null,
): string {
  const dir = path.join(process.cwd(), 'uploads', 'avatars');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const initials = getInitials(firstName, lastName, username);

  // Chọn màu gradient cố định dựa trên userId để mỗi người dùng có màu nhận diện riêng
  const colorIndex = Math.abs(Number(userId) || 0) % AVATAR_GRADIENTS.length;
  const palette = AVATAR_GRADIENTS[colorIndex];

  // Tạo nội dung SVG vector sắc nét
  const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <defs>
    <linearGradient id="avatarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.start}" />
      <stop offset="100%" stop-color="${palette.end}" />
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" rx="100" fill="url(#avatarGrad)" />
  <text x="50%" y="54%" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-size="76" font-weight="700" fill="#FFFFFF" text-anchor="middle" dominant-baseline="middle" letter-spacing="2">${initials}</text>
</svg>`.trim();

  const fileName = `avatar-default-${userId}-${Date.now()}.svg`;
  const filePath = path.join(dir, fileName);

  fs.writeFileSync(filePath, svgContent, 'utf-8');

  return `/api/uploads/avatars/${fileName}`;
}

