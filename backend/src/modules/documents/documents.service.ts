import { Injectable, InternalServerErrorException, NotFoundException, ForbiddenException, OnModuleInit } from '@nestjs/common';
import { sql, poolPromise } from '../../core/database/database.provider';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { SubscriptionService } from '../subscription/subscription.service';
import { isAdminUser } from '../../common/utils/admin.util';

type DocumentViewer = { id?: number | string; role?: string; isApiKey?: boolean };

@Injectable()
export class DocumentsService implements OnModuleInit {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  async onModuleInit() {
    const pool = await poolPromise;
    await pool?.request().query(`
      CREATE TABLE IF NOT EXISTS \`LegalDocuments\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` LONGTEXT NULL,
        \`documentNumber\` VARCHAR(100) NULL,
        \`issueDate\` DATETIME NULL,
        \`fileUrl\` VARCHAR(1000) NULL,
        \`fileType\` VARCHAR(50) NULL DEFAULT 'pdf',
        \`status\` VARCHAR(50) NOT NULL DEFAULT 'approved',
        \`submittedBy\` INT NULL,
        \`submittedByName\` VARCHAR(150) NULL,
        \`reviewNote\` TEXT NULL,
        \`reviewedAt\` DATETIME NULL,
        \`reviewedBy\` INT NULL,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
  }

  async findAll() {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');
    const result = await pool.request().query('SELECT * FROM `LegalDocuments` WHERE (`status` = \'approved\' OR `status` IS NULL) ORDER BY `createdAt` DESC');
    return { message: 'Lấy danh sách văn bản thành công', data: result.recordset };
  }

  async findOne(id: string, viewer?: DocumentViewer) {
    return { message: 'Lấy thông tin văn bản thành công', data: await this.getVisibleById(id, viewer) };
  }

  async download(id: string, viewer?: DocumentViewer) {
    const document = await this.getVisibleById(id, viewer);
    return { message: 'Tải văn bản thành công', data: { fileUrl: document.fileUrl, fileType: document.fileType } };
  }

  async create(dto: CreateDocumentDto) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');
    const result = await pool.request()
      .input('title', sql.NVarChar, dto.title)
      .input('description', sql.NVarChar, dto.description)
      .input('fileUrl', sql.NVarChar, dto.fileUrl || null)
      .input('fileType', sql.NVarChar, dto.fileType || 'pdf')
      .input('status', sql.VarChar, 'approved')
      .query('INSERT INTO `LegalDocuments` (`title`, `description`, `fileUrl`, `fileType`, `status`, `createdAt`, `updatedAt`) VALUES (@title, @description, @fileUrl, @fileType, @status, NOW(), NOW())');
    return { message: 'Tạo văn bản thành công', data: { id: result.insertId, ...dto, fileType: dto.fileType || 'pdf' } };
  }

  /**
   * User proposal for Legal Document (Only for PRO / MAX subscription tiers or Admin)
   */
  async propose(dto: CreateDocumentDto, userId: number, username: string, isAdmin = false) {
    const canPropose = await this.subscriptionService.canUserProposeContent(userId, isAdmin);
    if (!canPropose) {
      throw new ForbiddenException(
        'Tính năng đề xuất tài liệu pháp luật chỉ dành cho thành viên đăng ký gói PRO hoặc MAX trở lên. Vui lòng nâng cấp gói cước để tiếp tục.',
      );
    }

    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');

    const result = await pool
      .request()
      .input('title', sql.NVarChar, dto.title)
      .input('description', sql.NVarChar, dto.description || '')
      .input('fileUrl', sql.NVarChar, dto.fileUrl || null)
      .input('fileType', sql.NVarChar, dto.fileType || 'pdf')
      .input('status', sql.VarChar, 'pending')
      .input('submittedBy', sql.Int, userId)
      .input('submittedByName', sql.NVarChar, username)
      .query(`
        INSERT INTO \`LegalDocuments\` 
          (\`title\`, \`description\`, \`fileUrl\`, \`fileType\`, \`status\`, \`submittedBy\`, \`submittedByName\`, \`createdAt\`, \`updatedAt\`) 
        VALUES 
          (@title, @description, @fileUrl, @fileType, @status, @submittedBy, @submittedByName, NOW(), NOW())
      `);

    const createdId = result.insertId;
    return {
      message: 'Đề xuất tài liệu pháp luật thành công! Tài liệu đang chờ Admin kiểm duyệt trước khi đưa vào kho lưu trữ.',
      data: {
        id: createdId,
        title: dto.title,
        status: 'pending',
        submittedBy: userId,
        submittedByName: username,
      },
    };
  }

  /**
   * Admin proposal review: list all legal document proposals with status filter
   */
  async findProposals(status?: string, page = 1, limit = 50) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');

    const pageSize = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.min(Math.floor(Number(limit)), 100) : 50;
    const pageNumber = Number.isFinite(Number(page)) && Number(page) > 0 ? Math.floor(Number(page)) : 1;
    const request = pool.request();

    let query = 'SELECT * FROM `LegalDocuments`';
    if (status && status !== 'all') {
      query += ' WHERE `status` = @status';
      request.input('status', sql.VarChar, status);
    }
    query += ` ORDER BY \`createdAt\` DESC LIMIT ${pageSize} OFFSET ${(pageNumber - 1) * pageSize}`;

    const result = await request.query(query);
    const countRes = await pool.request().query('SELECT status, COUNT(*) as count FROM `LegalDocuments` GROUP BY status');

    return {
      message: 'Danh sách đề xuất tài liệu pháp luật',
      data: result.recordset || [],
      page: pageNumber,
      limit: pageSize,
      countsByStatus: countRes.recordset || [],
    };
  }

  /**
   * Admin review action: Approve or Reject legal document proposal
   */
  async reviewProposal(id: string | number, adminId: number, action: 'approve' | 'reject', reviewNote?: string) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');
    await this.getById(String(id));

    const newStatus = action === 'approve' ? 'approved' : 'rejected';
    await pool
      .request()
      .input('id', sql.Int, Number(id))
      .input('status', sql.VarChar, newStatus)
      .input('reviewNote', sql.NVarChar, reviewNote || null)
      .input('reviewedBy', sql.Int, adminId)
      .query(`
        UPDATE \`LegalDocuments\`
        SET \`status\` = @status,
            \`reviewNote\` = @reviewNote,
            \`reviewedBy\` = @reviewedBy,
            \`reviewedAt\` = NOW(),
            \`updatedAt\` = NOW()
        WHERE \`id\` = @id
      `);

    return {
      message: action === 'approve' ? 'Đã duyệt tài liệu pháp luật thành công.' : 'Đã từ chối tài liệu đề xuất.',
      data: {
        id: Number(id),
        status: newStatus,
        reviewNote: reviewNote || null,
      },
    };
  }

  /**
   * Get document proposals submitted by a specific user
   */
  async getMyProposals(userId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');
    const result = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query('SELECT * FROM `LegalDocuments` WHERE `submittedBy` = @userId ORDER BY `createdAt` DESC');

    return {
      message: 'Danh sách tài liệu pháp luật bạn đã đề xuất',
      data: result.recordset || [],
    };
  }

  async update(id: string, dto: UpdateDocumentDto) {
    const current = await this.getById(id);
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');
    await pool.request()
      .input('id', sql.Int, Number(id))
      .input('title', sql.NVarChar, dto.title ?? current.title)
      .input('description', sql.NVarChar, dto.description ?? current.description)
      .input('fileUrl', sql.NVarChar, dto.fileUrl ?? current.fileUrl)
      .input('fileType', sql.NVarChar, dto.fileType ?? current.fileType)
      .query('UPDATE `LegalDocuments` SET `title` = @title, `description` = @description, `fileUrl` = @fileUrl, `fileType` = @fileType, `updatedAt` = NOW() WHERE `id` = @id');
    return { message: 'Cập nhật văn bản thành công', data: { ...current, ...dto, id: Number(id) } };
  }

  async remove(id: string) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');
    const result = await pool.request().input('id', sql.Int, Number(id)).query('DELETE FROM `LegalDocuments` WHERE `id` = @id');
    if (!result.rowsAffected?.[0]) throw new NotFoundException('Không tìm thấy văn bản.');
    return { message: 'Xóa văn bản thành công' };
  }

  /**
   * Văn bản chưa được duyệt (status khác 'approved' và khác NULL) chỉ quản trị viên và chính người đề xuất
   * xem/tải được; người khác nhận 404 như văn bản không tồn tại.
   */
  private async getVisibleById(id: string, viewer?: DocumentViewer) {
    const document = await this.getById(id);
    const approved = document.status === 'approved' || document.status === null || document.status === undefined;
    const isOwner =
      viewer && document.submittedBy !== null && document.submittedBy !== undefined && Number(document.submittedBy) === Number(viewer.id);
    if (!approved && !isAdminUser(viewer as any) && !isOwner) {
      throw new NotFoundException(`Không tìm thấy văn bản với ID: ${id}`);
    }
    return document;
  }

  private async getById(id: string) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) throw new NotFoundException('ID văn bản không hợp lệ.');
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');
    const result = await pool.request().input('id', sql.Int, numericId).query('SELECT * FROM `LegalDocuments` WHERE `id` = @id');
    if (!result.recordset?.[0]) throw new NotFoundException('Không tìm thấy văn bản.');
    return result.recordset[0];
  }
}
