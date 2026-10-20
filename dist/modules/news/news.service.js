"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var NewsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.NewsService = void 0;
const common_1 = require("@nestjs/common");
const fs = require("fs");
const path = require("path");
const database_provider_1 = require("../../core/database/database.provider");
let NewsService = NewsService_1 = class NewsService {
    constructor() {
        this.logger = new common_1.Logger(NewsService_1.name);
        this.tablesInitialized = false;
    }
    async onModuleInit() {
        await this.ensureTablesAndSeed();
    }
    async ensureTablesAndSeed() {
        if (this.tablesInitialized)
            return;
        try {
            const pool = await database_provider_1.poolPromise;
            if (!pool) {
                this.logger.warn('Database pool chưa sẵn sàng để khởi tạo bảng News');
                return;
            }
            await pool.request().query(`
        CREATE TABLE IF NOT EXISTS \`News\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`title\` VARCHAR(255) NOT NULL,
          \`content\` LONGTEXT NOT NULL,
          \`mediaUrl\` VARCHAR(1000) NULL,
          \`mediaType\` VARCHAR(50) NULL DEFAULT 'image',
          \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX \`IX_News_createdAt\` (\`createdAt\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
            this.tablesInitialized = true;
            this.logger.log('✅ Bảng News đã được kiểm tra / khởi tạo thành công.');
            const countResult = await pool.request().query('SELECT COUNT(*) as total FROM `News`');
            const total = countResult.recordset?.[0]?.total || 0;
            if (Number(total) === 0) {
                this.logger.log('🌱 Bảng News đang rỗng. Đang tự động nạp dữ liệu tin tức mẫu...');
                await this.seedInitialNews();
            }
        }
        catch (err) {
            this.logger.error(`Lỗi khi khởi tạo / seed bảng News: ${err.message}`);
        }
    }
    async seedInitialNews() {
        const candidatePaths = [
            path.join(__dirname, '../../data/news-seed.json'),
            path.join(__dirname, '../data/news-seed.json'),
            path.join(process.cwd(), 'src/data/news-seed.json'),
            path.join(process.cwd(), 'backend/src/data/news-seed.json'),
            path.join(process.cwd(), 'data/news-seed.json'),
        ];
        let rawData = '';
        let seedFilePath = '';
        for (const p of candidatePaths) {
            if (fs.existsSync(p)) {
                rawData = fs.readFileSync(p, 'utf-8');
                seedFilePath = p;
                break;
            }
        }
        if (!rawData) {
            this.logger.warn('Không tìm thấy tệp news-seed.json để tự động nạp dữ liệu.');
            return 0;
        }
        try {
            const items = JSON.parse(rawData);
            if (!Array.isArray(items) || items.length === 0) {
                return 0;
            }
            await this.bulkCreate(items);
            this.logger.log(`🎉 Đã tự động nạp ${items.length} bài viết tin tức từ ${seedFilePath} vào MySQL!`);
            return items.length;
        }
        catch (e) {
            this.logger.error(`Lỗi phân tích tệp seed news: ${e.message}`);
            return 0;
        }
    }
    async findAll(search, limit, page) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Kết nối CSDL thất bại');
        }
        const requestedLimit = Number(limit);
        const requestedPage = Number(page);
        const pageSize = Number.isFinite(requestedLimit) && requestedLimit > 0
            ? Math.min(Math.floor(requestedLimit), 100)
            : 50;
        const pageNumber = Number.isFinite(requestedPage) && requestedPage > 0
            ? Math.floor(requestedPage)
            : 1;
        const offset = (pageNumber - 1) * pageSize;
        let queryStr = 'SELECT * FROM `News`';
        const req = pool.request();
        if (search && search.trim()) {
            queryStr += ' WHERE `title` LIKE @search OR `content` LIKE @search';
            req.input('search', database_provider_1.sql.NVarChar, `%${search.trim()}%`);
        }
        queryStr += ` ORDER BY \`createdAt\` DESC LIMIT ${pageSize} OFFSET ${offset}`;
        const result = await req.query(queryStr);
        return {
            message: 'Lấy danh sách tin tức thành công',
            data: result.recordset,
            page: pageNumber,
            limit: pageSize,
        };
    }
    async findOne(id) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Kết nối CSDL thất bại');
        }
        const numericId = Number(id);
        if (isNaN(numericId)) {
            throw new common_1.NotFoundException(`ID tin tức không hợp lệ: ${id}`);
        }
        const result = await pool
            .request()
            .input('id', database_provider_1.sql.Int, numericId)
            .query('SELECT * FROM `News` WHERE `id` = @id');
        if (!result.recordset || result.recordset.length === 0) {
            throw new common_1.NotFoundException(`Không tìm thấy bài viết tin tức với ID: ${id}`);
        }
        return {
            message: 'Lấy chi tiết tin tức thành công',
            data: result.recordset[0],
        };
    }
    async create(dto) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Kết nối CSDL thất bại');
        }
        const result = await pool
            .request()
            .input('title', database_provider_1.sql.NVarChar, dto.title)
            .input('content', database_provider_1.sql.NVarChar, dto.content)
            .input('mediaUrl', database_provider_1.sql.NVarChar, dto.mediaUrl || null)
            .input('mediaType', database_provider_1.sql.NVarChar, dto.mediaType || 'image')
            .query(`
        INSERT INTO \`News\` (\`title\`, \`content\`, \`mediaUrl\`, \`mediaType\`, \`createdAt\`, \`updatedAt\`)
        VALUES (@title, @content, @mediaUrl, @mediaType, NOW(), NOW())
      `);
        const createdId = result.recordset?.[0]?.id;
        return {
            message: 'Tạo bài viết tin tức thành công',
            data: {
                id: createdId,
                title: dto.title,
                content: dto.content,
                mediaUrl: dto.mediaUrl || null,
                mediaType: dto.mediaType || 'image',
            },
        };
    }
    async bulkCreate(items) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Kết nối CSDL thất bại');
        }
        if (!items || items.length === 0) {
            return { message: 'Danh sách rỗng, không có bản ghi nào được import', count: 0 };
        }
        let insertedCount = 0;
        for (const item of items) {
            await pool
                .request()
                .input('title', database_provider_1.sql.NVarChar, item.title)
                .input('content', database_provider_1.sql.NVarChar, item.content)
                .input('mediaUrl', database_provider_1.sql.NVarChar, item.mediaUrl || null)
                .input('mediaType', database_provider_1.sql.NVarChar, item.mediaType || 'image')
                .query(`
          INSERT INTO \`News\` (\`title\`, \`content\`, \`mediaUrl\`, \`mediaType\`, \`createdAt\`, \`updatedAt\`)
          VALUES (@title, @content, @mediaUrl, @mediaType, NOW(), NOW())
        `);
            insertedCount++;
        }
        return {
            message: `Đã import thành công ${insertedCount} bài viết tin tức vào CSDL`,
            count: insertedCount,
        };
    }
    async update(id, dto) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Kết nối CSDL thất bại');
        }
        const numericId = Number(id);
        if (isNaN(numericId)) {
            throw new common_1.NotFoundException(`ID tin tức không hợp lệ: ${id}`);
        }
        const existing = await pool
            .request()
            .input('id', database_provider_1.sql.Int, numericId)
            .query('SELECT * FROM `News` WHERE `id` = @id');
        if (!existing.recordset || existing.recordset.length === 0) {
            throw new common_1.NotFoundException(`Không tìm thấy bài viết tin tức với ID: ${id}`);
        }
        const current = existing.recordset[0];
        const newTitle = dto.title !== undefined ? dto.title : current.title;
        const newContent = dto.content !== undefined ? dto.content : current.content;
        const newMediaUrl = dto.mediaUrl !== undefined ? dto.mediaUrl : current.mediaUrl;
        const newMediaType = dto.mediaType !== undefined ? dto.mediaType : current.mediaType;
        await pool
            .request()
            .input('id', database_provider_1.sql.Int, numericId)
            .input('title', database_provider_1.sql.NVarChar, newTitle)
            .input('content', database_provider_1.sql.NVarChar, newContent)
            .input('mediaUrl', database_provider_1.sql.NVarChar, newMediaUrl)
            .input('mediaType', database_provider_1.sql.NVarChar, newMediaType)
            .query(`
        UPDATE \`News\`
        SET \`title\` = @title,
            \`content\` = @content,
            \`mediaUrl\` = @mediaUrl,
            \`mediaType\` = @mediaType,
            \`updatedAt\` = NOW()
        WHERE \`id\` = @id
      `);
        return {
            message: `Cập nhật bài viết tin tức #${id} thành công`,
            data: {
                id: numericId,
                title: newTitle,
                content: newContent,
                mediaUrl: newMediaUrl,
                mediaType: newMediaType,
            },
        };
    }
    async remove(id) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Kết nối CSDL thất bại');
        }
        const numericId = Number(id);
        if (isNaN(numericId)) {
            throw new common_1.NotFoundException(`ID tin tức không hợp lệ: ${id}`);
        }
        const result = await pool
            .request()
            .input('id', database_provider_1.sql.Int, numericId)
            .query('DELETE FROM \`News\` WHERE \`id\` = @id');
        if (result.rowsAffected?.[0] === 0) {
            throw new common_1.NotFoundException(`Không tìm thấy bài viết tin tức với ID: ${id}`);
        }
        return {
            message: `Xóa bài viết tin tức #${id} thành công`,
        };
    }
};
exports.NewsService = NewsService;
exports.NewsService = NewsService = NewsService_1 = __decorate([
    (0, common_1.Injectable)()
], NewsService);
//# sourceMappingURL=news.service.js.map