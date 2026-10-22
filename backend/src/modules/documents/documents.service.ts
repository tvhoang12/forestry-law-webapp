import { Injectable, InternalServerErrorException, NotFoundException, OnModuleInit } from '@nestjs/common';
import { sql, poolPromise } from '../../core/database/database.provider';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';

@Injectable()
export class DocumentsService implements OnModuleInit {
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
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
  }

  async findAll() {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Kết nối CSDL thất bại');
    const result = await pool.request().query('SELECT * FROM `LegalDocuments` ORDER BY `createdAt` DESC');
    return { message: 'Lấy danh sách văn bản thành công', data: result.recordset };
  }

  async findOne(id: string) {
    return { message: 'Lấy thông tin văn bản thành công', data: await this.getById(id) };
  }

  async download(id: string) {
    const document = await this.getById(id);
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
      .query('INSERT INTO `LegalDocuments` (`title`, `description`, `fileUrl`, `fileType`) VALUES (@title, @description, @fileUrl, @fileType)');
    return { message: 'Tạo văn bản thành công', data: { id: result.recordset?.[0]?.id, ...dto, fileType: dto.fileType || 'pdf' } };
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
