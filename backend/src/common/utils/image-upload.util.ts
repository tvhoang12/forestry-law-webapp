import { HttpStatus } from '@nestjs/common';
import * as fs from 'fs';
import { httpError } from './http-error.util';

/**
 * Kiểm tra ảnh do người dùng tải lên (ảnh đại diện, ảnh bài viết).
 *
 * Tệp tải lên được phục vụ cùng origin với ứng dụng (/uploads, /api/uploads), nên một tệp HTML hay SVG có
 * script là lỗ hổng XSS lưu trữ. Vì vậy:
 * - chỉ nhận ảnh raster jpg, png, gif, webp (không nhận SVG);
 * - đuôi tệp lưu trên đĩa lấy theo kiểu ảnh đã kiểm tra, KHÔNG lấy từ tên tệp client gửi (client gửi
 *   mimetype image/png kèm tên x.html thì trước đây tệp được lưu thành .html);
 * - sau khi lưu, đối chiếu chữ ký nhị phân đầu tệp với kiểu ảnh khai báo; không khớp thì xóa tệp vừa lưu
 *   và trả 400.
 */
const IMAGE_TYPES: Record<string, { ext: string; matches: (head: Buffer) => boolean }> = {
  'image/jpeg': {
    ext: '.jpg',
    matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  'image/png': {
    ext: '.png',
    matches: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  'image/gif': {
    ext: '.gif',
    matches: (b) => b.length >= 6 && ['GIF87a', 'GIF89a'].includes(b.subarray(0, 6).toString('ascii')),
  },
  'image/webp': {
    ext: '.webp',
    matches: (b) => b.length >= 12 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
};

export const ALLOWED_IMAGE_LABEL = 'jpg, png, gif, webp';

/** Chuẩn hóa mimetype client gửi (image/jpg là cách viết sai phổ biến của image/jpeg). */
function normalizeImageType(mimetype: string): string {
  const type = String(mimetype || '').trim().toLowerCase();
  return type === 'image/jpg' ? 'image/jpeg' : type;
}

function notAllowedError() {
  return httpError(
    HttpStatus.BAD_REQUEST,
    'UPLOAD_TYPE_NOT_ALLOWED',
    `Chỉ cho phép tải lên ảnh ${ALLOWED_IMAGE_LABEL} (không nhận SVG).`,
  );
}

/** fileFilter cho multer: từ chối mọi kiểu ngoài danh sách ảnh raster. */
export function imageFileFilter(_req: unknown, file: { mimetype: string }, cb: (error: Error | null, accept: boolean) => void): void {
  if (!IMAGE_TYPES[normalizeImageType(file.mimetype)]) {
    cb(notAllowedError(), false);
    return;
  }
  cb(null, true);
}

/** Đuôi tệp lưu trên đĩa, suy từ kiểu ảnh đã qua imageFileFilter. */
export function imageExtensionFor(mimetype: string): string {
  const type = IMAGE_TYPES[normalizeImageType(mimetype)];
  if (!type) throw notAllowedError();
  return type.ext;
}

/** Video nhúng trong nội dung tin tức (data URI); trang chi tiết tin hiển thị thẻ <video>. */
const VIDEO_TYPES: Record<string, { ext: string; matches: (head: Buffer) => boolean }> = {
  'video/mp4': { ext: '.mp4', matches: (b) => b.length >= 8 && b.subarray(4, 8).toString('ascii') === 'ftyp' },
  'video/webm': { ext: '.webm', matches: (b) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
  'video/ogg': { ext: '.ogv', matches: (b) => b.length >= 4 && b.subarray(0, 4).toString('ascii') === 'OggS' },
};

export const ALLOWED_EMBEDDED_MEDIA_LABEL = `${ALLOWED_IMAGE_LABEL}, mp4, webm, ogg`;

export interface DecodedEmbeddedMedia {
  buffer: Buffer;
  ext: string;
  mimeType: string;
  type: 'image' | 'video';
}

/**
 * Giải mã ảnh/video base64 nhúng trong nội dung (data:<kiểu>;base64,...). Chỉ nhận ảnh raster và video
 * mp4/webm/ogg; đuôi tệp lấy theo kiểu đã kiểm tra (trước đây lấy nguyên subtype client khai, nên
 * data:image/svg+xml hay data:image/html thành tệp .svg/.html phục vụ cùng origin). Dữ liệu phải có chữ ký
 * nhị phân khớp kiểu khai báo. Sai thì ném 400, không ghi gì.
 */
export function decodeEmbeddedMedia(mimetype: string, base64Data: string): DecodedEmbeddedMedia {
  const mimeType = normalizeImageType(mimetype);
  const spec = IMAGE_TYPES[mimeType] || VIDEO_TYPES[mimeType];
  const type: 'image' | 'video' = mimeType.startsWith('video/') ? 'video' : 'image';
  if (!spec) {
    throw httpError(
      HttpStatus.BAD_REQUEST,
      'UPLOAD_TYPE_NOT_ALLOWED',
      `Ảnh/video nhúng trong nội dung chỉ nhận ${ALLOWED_EMBEDDED_MEDIA_LABEL} (không nhận SVG); nhận được ${mimeType || 'không rõ kiểu'}.`,
    );
  }
  const buffer = Buffer.from(base64Data, 'base64');
  if (!spec.matches(buffer.subarray(0, 12))) {
    throw httpError(
      HttpStatus.BAD_REQUEST,
      type === 'video' ? 'UPLOAD_INVALID_VIDEO' : 'UPLOAD_INVALID_IMAGE',
      `Dữ liệu nhúng khai là ${mimeType} nhưng không phải ${spec.ext.slice(1)} hợp lệ.`,
    );
  }
  return { buffer, ext: spec.ext, mimeType, type };
}

/**
 * Đối chiếu nội dung tệp đã lưu với kiểu ảnh khai báo. Không khớp thì xóa tệp vừa lưu và ném 400
 * UPLOAD_INVALID_IMAGE.
 */
export function assertUploadedImage(file: { path: string; mimetype: string }): void {
  const type = IMAGE_TYPES[normalizeImageType(file.mimetype)];
  let head = Buffer.alloc(0);
  if (type) {
    const fd = fs.openSync(file.path, 'r');
    try {
      const buffer = Buffer.alloc(12);
      const bytesRead = fs.readSync(fd, buffer, 0, 12, 0);
      head = buffer.subarray(0, bytesRead);
    } finally {
      fs.closeSync(fd);
    }
  }
  if (!type || !type.matches(head)) {
    fs.rmSync(file.path, { force: true });
    throw httpError(
      HttpStatus.BAD_REQUEST,
      'UPLOAD_INVALID_IMAGE',
      `Nội dung tệp không phải ảnh ${type ? type.ext.slice(1) : ALLOWED_IMAGE_LABEL} hợp lệ.`,
    );
  }
}
