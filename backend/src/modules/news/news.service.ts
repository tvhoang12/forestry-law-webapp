import { Injectable, InternalServerErrorException, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { sql, poolPromise } from '../../core/database/database.provider';
import { CreateNewsDto } from './dto/create-news.dto';
import { UpdateNewsDto } from './dto/update-news.dto';

@Injectable()
export class NewsService implements OnModuleInit {
  private readonly logger = new Logger(NewsService.name);
  private tablesInitialized = false;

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
          \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX \`IX_News_createdAt\` (\`createdAt\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      const categoryColumn = await pool.request().query("SELECT COUNT(*) AS total FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'categoryName'");
      if (Number(categoryColumn.recordset?.[0]?.total || 0) === 0) {
        await pool.request().query('ALTER TABLE `News` ADD COLUMN `categoryName` VARCHAR(150) NULL');
      }
      this.tablesInitialized = true;
      const countResult = await pool.request().query('SELECT COUNT(*) as total FROM `News`');
      if (Number(countResult.recordset?.[0]?.total || 0) === 0) await this.seedInitialNews();
    } catch (error: any) { this.logger.error(`Lỗi khởi tạo bảng News: ${error.message}`); }
  }

  async seedInitialNews(): Promise<number> {
    const candidates = [path.join(__dirname, '../../../data/news-seed.json'), path.join(__dirname, '../../data/news-seed.json'), path.join(process.cwd(), 'data/news-seed.json'), path.join(process.cwd(), 'src/data/news-seed.json'), path.join(process.cwd(), 'backend/src/data/news-seed.json')];
    const filePath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!filePath) return 0;
    try {
      const items: CreateNewsDto[] = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      await this.bulkCreate(items);
      return items.length;
    } catch (error: any) { this.logger.error(`Lỗi seed News: ${error.message}`); return 0; }
  }

  async findAll(search?: string, limit?: number, page?: number) {
    const pool = await this.getPool();
    const pageSize = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.min(Math.floor(Number(limit)), 100) : 50;
    const pageNumber = Number.isFinite(Number(page)) && Number(page) > 0 ? Math.floor(Number(page)) : 1;
    const request = pool.request();
    let query = 'SELECT * FROM `News`';
    if (search?.trim()) { query += ' WHERE `title` LIKE @search OR `content` LIKE @search'; request.input('search', sql.NVarChar, `%${search.trim()}%`); }
    query += ` ORDER BY \`createdAt\` DESC LIMIT ${pageSize} OFFSET ${(pageNumber - 1) * pageSize}`;
    const result = await request.query(query);
    return { message: 'Lấy danh sách tin tức thành công', data: result.recordset, page: pageNumber, limit: pageSize };
  }

  async findOne(id: number | string) { return { message: 'Lấy chi tiết tin tức thành công', data: await this.getById(id) }; }

  async create(dto: CreateNewsDto) {
    const pool = await this.getPool();
    const result = await pool.request().input('title', sql.NVarChar, dto.title).input('content', sql.NVarChar, dto.content).input('mediaUrl', sql.NVarChar, dto.mediaUrl || null).input('mediaType', sql.NVarChar, dto.mediaType || 'image').input('categoryName', sql.NVarChar, dto.categoryName || null).query('INSERT INTO `News` (`title`, `content`, `mediaUrl`, `mediaType`, `categoryName`, `createdAt`, `updatedAt`) VALUES (@title, @content, @mediaUrl, @mediaType, @categoryName, NOW(), NOW())');
    return { message: 'Tạo bài viết tin tức thành công', data: { id: result.recordset?.[0]?.id, ...dto, mediaType: dto.mediaType || 'image' } };
  }

  async bulkCreate(items: CreateNewsDto[]) {
    if (!items?.length) return { message: 'Danh sách rỗng', count: 0 };
    for (const item of items) await this.create(item);
    return { message: `Đã import thành công ${items.length} bài viết tin tức vào CSDL`, count: items.length };
  }

  async update(id: number | string, dto: UpdateNewsDto) {
    const current = await this.getById(id);
    const pool = await this.getPool();
    const values = { title: dto.title ?? current.title, content: dto.content ?? current.content, mediaUrl: dto.mediaUrl ?? current.mediaUrl, mediaType: dto.mediaType ?? current.mediaType, categoryName: dto.categoryName ?? current.categoryName };
    await pool.request().input('id', sql.Int, Number(id)).input('title', sql.NVarChar, values.title).input('content', sql.NVarChar, values.content).input('mediaUrl', sql.NVarChar, values.mediaUrl).input('mediaType', sql.NVarChar, values.mediaType).input('categoryName', sql.NVarChar, values.categoryName).query('UPDATE `News` SET `title` = @title, `content` = @content, `mediaUrl` = @mediaUrl, `mediaType` = @mediaType, `categoryName` = @categoryName, `updatedAt` = NOW() WHERE `id` = @id');
    return { message: `Cập nhật bài viết tin tức #${id} thành công`, data: { id: Number(id), ...values } };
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
