import { Injectable, InternalServerErrorException, Logger, NotFoundException, ForbiddenException, OnModuleInit, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { httpError } from '../../common/utils/http-error.util';
import { ALLOWED_EMBEDDED_MEDIA_LABEL, decodeEmbeddedMedia } from '../../common/utils/image-upload.util';
import { sql, poolPromise } from '../../core/database/database.provider';
import { CreateNewsDto, NewsMediaDto } from './dto/create-news.dto';
import { UpdateNewsDto } from './dto/update-news.dto';
import { SubscriptionService } from '../subscription/subscription.service';
import { isAdminUser } from '../../common/utils/admin.util';

/** Bài chưa được duyệt (status khác 'approved' và khác NULL) chỉ quản trị viên và chính người đề xuất xem được; người khác nhận 404 như bài không tồn tại */
function isVisibleTo(
  record: { status?: string | null; submittedBy?: number | string | null },
  viewer?: { id?: number | string; role?: string; isApiKey?: boolean },
): boolean {
  if (record.status === 'approved' || record.status === null || record.status === undefined) return true;
  if (!viewer) return false;
  if (isAdminUser(viewer as any)) return true;
  return record.submittedBy !== null && record.submittedBy !== undefined && Number(record.submittedBy) === Number(viewer.id);
}

@Injectable()
export class NewsService implements OnModuleInit {
  private readonly logger = new Logger(NewsService.name);
  private tablesInitialized = false;

  constructor(private readonly subscriptionService: SubscriptionService) {}

  async onModuleInit() { await this.ensureTablesAndSeed(); }

  async ensureTablesAndSeed(): Promise<void> {
    if (this.tablesInitialized) return;
    try {
      const pool = await poolPromise;
      if (!pool) return;
      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS \`News\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`title\` VARCHAR(255) NOT NULL,
          \`content\` LONGTEXT NOT NULL,
          \`mediaUrl\` VARCHAR(1000) NULL,
          \`mediaType\` VARCHAR(50) NULL DEFAULT 'image',
          \`categoryName\` VARCHAR(150) NULL,
          \`media\` JSON NULL,
          \`thumbnailUrl\` VARCHAR(1000) NULL,
          \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX \`IX_News_createdAt\` (\`createdAt\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      const categoryColumn = await pool.request().query("SELECT COUNT(*) AS total FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'categoryName'");
      if (Number(categoryColumn.recordset?.[0]?.total || 0) === 0) {
        await pool.request().query('ALTER TABLE `News` ADD COLUMN `categoryName` VARCHAR(150) NULL');
      }
      const mediaColumn = await pool.request().query(
        "SELECT COUNT(*) AS total FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'media'",
      );
      if (Number(mediaColumn.recordset?.[0]?.total || 0) === 0) {
        await pool.request().query('ALTER TABLE `News` ADD COLUMN `media` JSON NULL');
      }
      const thumbnailColumn = await pool.request().query(
        "SELECT COUNT(*) AS total FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'thumbnailUrl'",
      );
      if (Number(thumbnailColumn.recordset?.[0]?.total || 0) === 0) {
        await pool.request().query('ALTER TABLE `News` ADD COLUMN `thumbnailUrl` VARCHAR(1000) NULL');
      }
      this.tablesInitialized = true;
      const countResult = await pool.request().query('SELECT COUNT(*) as total FROM `News`');
      if (Number(countResult.recordset?.[0]?.total || 0) === 0) await this.seedInitialNews();
    } catch (error: any) { this.logger.error(`Lỗi khởi tạo bảng News: ${error.message}`); }
  }

  async seedInitialNews(): Promise<number> {
    const candidates = [
      path.join(__dirname, '../../../data/news-seed.json'),
      path.join(__dirname, '../../data/news-seed.json'),
      path.join(process.cwd(), 'data/news-seed.json'),
      path.join(process.cwd(), 'src/data/news-seed.json'),
      path.join(process.cwd(), 'backend/src/data/news-seed.json'),
    ];
    const filePath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!filePath) return 0;
    try {
      const items: CreateNewsDto[] = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      await this.bulkCreate(items);
      return items.length;
    } catch (error: any) {
      this.logger.error(`Lỗi seed News: ${error.message}`);
      return 0;
    }
  }

  private ensureUploadsDir(): string {
    const uploadDir = path.join(process.cwd(), 'uploads', 'news');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    return uploadDir;
  }

  /** Bóc tách các ảnh/video base64 có trong HTML content hoặc mảng media: Lưu vật lý thành file tĩnh trong /uploads/news/, thay thế link nội bộ /api/uploads/news/ */
  private processBase64Media(
    rawContent: string,
    existingMedia?: NewsMediaDto[],
  ): { cleanContent: string; mediaList: NewsMediaDto[] } {
    const uploadDir = this.ensureUploadsDir();
    let content = rawContent || '';
    const mediaList: NewsMediaDto[] = Array.isArray(existingMedia) ? existingMedia.map((m) => ({ ...m })) : [];
    const pending: { filePath: string; buffer: Buffer }[] = [];

    const stage = (mimeType: string, base64Data: string, prefix: string) => {
      const media = decodeEmbeddedMedia(mimeType, base64Data);
      const fileName = `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${media.ext}`;
      pending.push({ filePath: path.join(uploadDir, fileName), buffer: media.buffer });
      return {
        url: `/api/uploads/news/${fileName}`,
        type: media.type,
        fileName,
        size: media.buffer.length,
        mimeType: media.mimeType,
      };
    };

    const base64Regex = /data:(image|video)\/([a-zA-Z0-9\+\-\.]+);base64,([A-Za-z0-9+/=]+)/g;
    content = content.replace(base64Regex, (_match, mediaCategory, subType, base64Data) => {
      const item = stage(`${mediaCategory}/${subType}`, base64Data, 'news-paste');
      mediaList.push(item);
      return item.url;
    });

    // 2. Quét các item trong mảng media nếu có phần tử chứa URL dạng base64
    for (const item of mediaList) {
      if (item.url && item.url.startsWith('data:')) {
        const m = item.url.match(/^data:(image|video)\/([a-zA-Z0-9\+\-\.]+);base64,([A-Za-z0-9+/=]+)$/);
        if (!m) {
          throw httpError(
            HttpStatus.BAD_REQUEST,
            'UPLOAD_TYPE_NOT_ALLOWED',
            `media[].url dạng data: phải là data:image/<kiểu>;base64,... hoặc data:video/<kiểu>;base64,... (${ALLOWED_EMBEDDED_MEDIA_LABEL}).`,
          );
        }
        const [, mediaCategory, subType, base64Data] = m;
        Object.assign(item, stage(`${mediaCategory}/${subType}`, base64Data, 'news-media'));
      }
    }

    const written: string[] = [];
    try {
      for (const file of pending) {
        fs.writeFileSync(file.filePath, file.buffer);
        written.push(file.filePath);
      }
    } catch (err: any) {
      for (const filePath of written) fs.rmSync(filePath, { force: true });
      throw httpError(
        HttpStatus.INTERNAL_SERVER_ERROR,
        'UPLOAD_WRITE_FAILED',
        `Không lưu được ảnh/video nhúng trong nội dung: ${err.message}`,
      );
    }

    return { cleanContent: content, mediaList };
  }

  /** Chuỗi rỗng/khoảng trắng nghĩa là không có thumbnail: lưu NULL */
  private normalizeThumbnail(value?: string | null): string | null {
    const trimmed = typeof value === 'string' ? value.trim() : '';
    return trimmed || null;
  }

  private formatNewsRecord(record: any) {
    if (!record) return record;
    let parsedMedia: any[] = [];
    if (Array.isArray(record.media)) {
      parsedMedia = record.media;
    } else if (typeof record.media === 'string') {
      try {
        parsedMedia = JSON.parse(record.media);
      } catch {
        parsedMedia = [];
      }
    } else if (record.media && typeof record.media === 'object') {
      parsedMedia = Array.isArray(record.media) ? record.media : [record.media];
    } else if (record.mediaUrl) {
      parsedMedia = [
        {
          url: record.mediaUrl,
          type: record.mediaType || 'image',
        },
      ];
    }
    return {
      ...record,
      media: parsedMedia,
    };
  }

  async findAll(search?: string, limit?: number, page?: number) {
    const pool = await this.getPool();
    const pageSize = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.min(Math.floor(Number(limit)), 100) : 50;
    const pageNumber = Number.isFinite(Number(page)) && Number(page) > 0 ? Math.floor(Number(page)) : 1;
    const request = pool.request();
    let query = 'SELECT * FROM `News` WHERE (`status` = \'approved\' OR `status` IS NULL)';
    if (search?.trim()) {
      query += ' AND (`title` LIKE @search OR `content` LIKE @search)';
      request.input('search', sql.NVarChar, `%${search.trim()}%`);
    }
    query += ` ORDER BY \`createdAt\` DESC LIMIT ${pageSize} OFFSET ${(pageNumber - 1) * pageSize}`;
    const result = await request.query(query);
    const data = (result.recordset || []).map((row) => this.formatNewsRecord(row));
    return { message: 'Lấy danh sách tin tức thành công', data, page: pageNumber, limit: pageSize };
  }

  /** User proposal for News (Only for PRO / MAX subscription tiers or Admin) */
  async propose(dto: CreateNewsDto, userId: number, username: string, isAdmin = false) {
    const canPropose = await this.subscriptionService.canUserProposeContent(userId, isAdmin);
    if (!canPropose) {
      throw new ForbiddenException(
        'Tính năng đề xuất bài viết tin tức chỉ dành cho thành viên đăng ký gói PRO hoặc MAX trở lên. Vui lòng nâng cấp gói cước để tiếp tục.',
      );
    }

    const pool = await this.getPool();
    const { cleanContent, mediaList } = this.processBase64Media(dto.content, dto.media);

    const primaryMedia = mediaList.find((m) => m.type === 'image') || mediaList[0];
    const coverUrl = dto.mediaUrl || primaryMedia?.url || null;
    const coverType = dto.mediaType || primaryMedia?.type || 'image';
    const mediaJson = mediaList.length > 0 ? JSON.stringify(mediaList) : null;

    const result = await pool
      .request()
      .input('title', sql.NVarChar, dto.title)
      .input('content', sql.NVarChar, cleanContent)
      .input('mediaUrl', sql.NVarChar, coverUrl)
      .input('mediaType', sql.NVarChar, coverType)
      .input('categoryName', sql.NVarChar, dto.categoryName || 'Đề xuất thành viên')
      .input('media', sql.NVarChar, mediaJson)
      .input('thumbnailUrl', sql.NVarChar, this.normalizeThumbnail(dto.thumbnailUrl))
      .input('status', sql.VarChar, 'pending')
      .input('submittedBy', sql.Int, userId)
      .input('submittedByName', sql.NVarChar, username)
      .query(`
        INSERT INTO \`News\` 
          (\`title\`, \`content\`, \`mediaUrl\`, \`mediaType\`, \`categoryName\`, \`media\`, \`thumbnailUrl\`, \`status\`, \`submittedBy\`, \`submittedByName\`, \`createdAt\`, \`updatedAt\`) 
        VALUES 
          (@title, @content, @mediaUrl, @mediaType, @categoryName, @media, @thumbnailUrl, @status, @submittedBy, @submittedByName, NOW(), NOW())
      `);

    const createdId = result.insertId;
    return {
      message: 'Đề xuất bài viết thành công! Bài viết của bạn đã được chuyển đến Ban biên tập và đang chờ Admin xét duyệt.',
      data: {
        id: createdId,
        title: dto.title,
        status: 'pending',
        submittedBy: userId,
        submittedByName: username,
      },
    };
  }

  /** Admin proposal review: list all proposals with status filter */
  async findProposals(status?: string, page = 1, limit = 50) {
    const pool = await this.getPool();
    const pageSize = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.min(Math.floor(Number(limit)), 100) : 50;
    const pageNumber = Number.isFinite(Number(page)) && Number(page) > 0 ? Math.floor(Number(page)) : 1;
    const request = pool.request();

    let query = 'SELECT * FROM `News`';
    if (status && status !== 'all') {
      query += ' WHERE `status` = @status';
      request.input('status', sql.VarChar, status);
    }
    query += ` ORDER BY \`createdAt\` DESC LIMIT ${pageSize} OFFSET ${(pageNumber - 1) * pageSize}`;

    const result = await request.query(query);
    const data = (result.recordset || []).map((row) => this.formatNewsRecord(row));

    const countRes = await pool.request().query('SELECT status, COUNT(*) as count FROM `News` GROUP BY status');

    return {
      message: 'Danh sách đề xuất bài viết tin tức',
      data,
      page: pageNumber,
      limit: pageSize,
      countsByStatus: countRes.recordset || [],
    };
  }

  /** Admin review action: Approve or Reject proposal */
  async reviewProposal(id: number | string, adminId: number, action: 'approve' | 'reject', reviewNote?: string) {
    const pool = await this.getPool();
    const current = await this.getById(id);

    const newStatus = action === 'approve' ? 'approved' : 'rejected';
    await pool
      .request()
      .input('id', sql.Int, Number(id))
      .input('status', sql.VarChar, newStatus)
      .input('reviewNote', sql.NVarChar, reviewNote || null)
      .input('reviewedBy', sql.Int, adminId)
      .query(`
        UPDATE \`News\`
        SET \`status\` = @status,
            \`reviewNote\` = @reviewNote,
            \`reviewedBy\` = @reviewedBy,
            \`reviewedAt\` = NOW(),
            \`updatedAt\` = NOW()
        WHERE \`id\` = @id
      `);

    return {
      message: action === 'approve' ? 'Đã duyệt xuất bản bài viết thành công.' : 'Đã từ chối bài viết đề xuất.',
      data: {
        id: Number(id),
        status: newStatus,
        reviewNote: reviewNote || null,
      },
    };
  }

  /** Get proposals submitted by a specific user */
  async getMyProposals(userId: number) {
    const pool = await this.getPool();
    const result = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query('SELECT * FROM `News` WHERE `submittedBy` = @userId ORDER BY `createdAt` DESC');

    const data = (result.recordset || []).map((row) => this.formatNewsRecord(row));
    return {
      message: 'Danh sách bài viết bạn đã đề xuất',
      data,
    };
  }

  async findOne(id: number | string, viewer?: { id?: number | string; role?: string; isApiKey?: boolean }) {
    const record = await this.getById(id);
    if (!isVisibleTo(record, viewer)) {
      throw new NotFoundException(`Không tìm thấy bài viết tin tức với ID: ${id}`);
    }
    return { message: 'Lấy chi tiết tin tức thành công', data: this.formatNewsRecord(record) };
  }

  async create(dto: CreateNewsDto) {
    const pool = await this.getPool();
    const { cleanContent, mediaList } = this.processBase64Media(dto.content, dto.media);

    const primaryMedia = mediaList.find((m) => m.type === 'image') || mediaList[0];
    const coverUrl = dto.mediaUrl || primaryMedia?.url || null;
    const coverType = dto.mediaType || primaryMedia?.type || 'image';
    const mediaJson = mediaList.length > 0 ? JSON.stringify(mediaList) : null;
    const thumbnailUrl = this.normalizeThumbnail(dto.thumbnailUrl);

    const result = await pool
      .request()
      .input('title', sql.NVarChar, dto.title)
      .input('content', sql.NVarChar, cleanContent)
      .input('mediaUrl', sql.NVarChar, coverUrl)
      .input('mediaType', sql.NVarChar, coverType)
      .input('categoryName', sql.NVarChar, dto.categoryName || null)
      .input('media', sql.NVarChar, mediaJson)
      .input('thumbnailUrl', sql.NVarChar, thumbnailUrl)
      .query(
        'INSERT INTO `News` (`title`, `content`, `mediaUrl`, `mediaType`, `categoryName`, `media`, `thumbnailUrl`, `createdAt`, `updatedAt`) VALUES (@title, @content, @mediaUrl, @mediaType, @categoryName, @media, @thumbnailUrl, NOW(), NOW())',
      );

    const createdId = result.insertId;
    return {
      message: 'Tạo bài viết tin tức thành công',
      data: {
        id: createdId,
        title: dto.title,
        content: cleanContent,
        mediaUrl: coverUrl,
        mediaType: coverType,
        categoryName: dto.categoryName || null,
        media: mediaList,
        thumbnailUrl,
      },
    };
  }

  async bulkCreate(items: CreateNewsDto[]) {
    if (!items?.length) return { message: 'Danh sách rỗng', count: 0 };
    for (const item of items) await this.create(item);
    return { message: `Đã import thành công ${items.length} bài viết tin tức vào CSDL`, count: items.length };
  }

  async update(id: number | string, dto: UpdateNewsDto) {
    const current = await this.getById(id);
    const pool = await this.getPool();

    let cleanContent = dto.content ?? current.content;
    let existingMediaList: NewsMediaDto[] = [];
    if (dto.media !== undefined) {
      existingMediaList = dto.media;
    } else if (current.media) {
      try {
        existingMediaList = typeof current.media === 'string' ? JSON.parse(current.media) : current.media;
      } catch {
        existingMediaList = [];
      }
    }

    if (dto.content) {
      const processed = this.processBase64Media(dto.content, existingMediaList);
      cleanContent = processed.cleanContent;
      existingMediaList = processed.mediaList;
    }

    const primaryMedia = existingMediaList.find((m) => m.type === 'image') || existingMediaList[0];
    const coverUrl = dto.mediaUrl ?? current.mediaUrl ?? primaryMedia?.url ?? null;
    const coverType = dto.mediaType ?? current.mediaType ?? primaryMedia?.type ?? 'image';
    const mediaJson = existingMediaList.length > 0 ? JSON.stringify(existingMediaList) : null;
    const thumbnailUrl =
      dto.thumbnailUrl !== undefined ? this.normalizeThumbnail(dto.thumbnailUrl) : current.thumbnailUrl ?? null;

    await pool
      .request()
      .input('id', sql.Int, Number(id))
      .input('title', sql.NVarChar, dto.title ?? current.title)
      .input('content', sql.NVarChar, cleanContent)
      .input('mediaUrl', sql.NVarChar, coverUrl)
      .input('mediaType', sql.NVarChar, coverType)
      .input('categoryName', sql.NVarChar, dto.categoryName ?? current.categoryName)
      .input('media', sql.NVarChar, mediaJson)
      .input('thumbnailUrl', sql.NVarChar, thumbnailUrl)
      .query(
        'UPDATE `News` SET `title` = @title, `content` = @content, `mediaUrl` = @mediaUrl, `mediaType` = @mediaType, `categoryName` = @categoryName, `media` = @media, `thumbnailUrl` = @thumbnailUrl, `updatedAt` = NOW() WHERE `id` = @id',
      );

    return {
      message: `Cập nhật bài viết tin tức #${id} thành công`,
      data: {
        id: Number(id),
        title: dto.title ?? current.title,
        content: cleanContent,
        mediaUrl: coverUrl,
        mediaType: coverType,
        categoryName: dto.categoryName ?? current.categoryName,
        media: existingMediaList,
        thumbnailUrl,
      },
    };
  }

  async remove(id: number | string) {
    const pool = await this.getPool();
    const result = await pool.request().input('id', sql.Int, Number(id)).query('DELETE FROM `News` WHERE `id` = @id');
    if (!result.rowsAffected?.[0]) throw new NotFoundException(`Không tìm thấy bài viết tin tức với ID: ${id}`);
    return { message: `Xóa bài viết tin tức #${id} thành công` };
  }

  private async getPool() {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');
    return pool;
  }

  private async getById(id: number | string) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) throw new NotFoundException(`ID tin tức không hợp lệ: ${id}`);
    const pool = await this.getPool();
    const result = await pool.request().input('id', sql.Int, numericId).query('SELECT * FROM `News` WHERE `id` = @id');
    if (!result.recordset?.[0]) throw new NotFoundException(`Không tìm thấy bài viết tin tức với ID: ${id}`);
    return result.recordset[0];
  }
}
