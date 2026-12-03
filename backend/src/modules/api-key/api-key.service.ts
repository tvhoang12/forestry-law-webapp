import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { sql, poolPromise, IDbPool } from '../../core/database/database.provider';
import { ApiKeyRecord, ApiKeyValidationResult } from '../../common/interfaces/api-key.interface';
import { generateRawApiKey, hashApiKey, isValidApiKeyFormat } from '../../common/utils/api-key.util';
import { AdminCheckSubject, isAdminUser } from '../../common/utils/admin.util';
import { CreateApiKeyDto } from './dto/create-api-key.dto';

/** Người dùng đang gọi API quản lý khóa (lấy từ JwtAuthGuard). */
export type ApiKeyActor = AdminCheckSubject & { id: number | string };

/** Tài khoản sở hữu một khóa API, xác định qua bảng Developers. */
export interface ApiKeyOwner {
  id: number;
  username: string;
  role: string;
}

const KEY_PUBLIC_COLUMNS =
  'k.id, k.developerId, k.name, k.keyPrefix, k.status, k.expiresAt, k.lastUsedAt, k.createdAt, k.revokedAt';

@Injectable()
export class ApiKeyService {
  private inMemoryCache: Map<string, ApiKeyRecord> = new Map();
  private tablesInitialized = false;

  constructor() {
    this.ensureTablesExist().catch((err) => {
      console.warn('ApiKey tables initialization deferred/failed:', err.message);
    });
  }

  private async getPool(): Promise<IDbPool> {
    const pool = await poolPromise;
    if (!pool) {
      throw new ServiceUnavailableException('Không kết nối được cơ sở dữ liệu.');
    }
    return pool;
  }

  /**
   * Auto-creates ApiKeys and ApiKeyLogs database tables if they do not exist yet.
   * Bảng Developers KHÔNG được tạo ở đây: nó được tạo bằng migration
   * database/migrations/2026_add_api_key_developers.sql, và mỗi developerId chỉ được
   * thêm trực tiếp trong database, không có API nào tạo được.
   */
  private async ensureTablesExist() {
    if (this.tablesInitialized) return;
    try {
      const pool = await poolPromise;
      if (!pool) return;

      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS ApiKeys (
          id INT AUTO_INCREMENT PRIMARY KEY,
          developerId VARCHAR(100) NOT NULL,
          name VARCHAR(200) NOT NULL,
          keyPrefix VARCHAR(50) NOT NULL,
          keyHash VARCHAR(64) NOT NULL UNIQUE,
          status VARCHAR(20) NOT NULL DEFAULT 'active',
          expiresAt DATETIME NULL,
          lastUsedAt DATETIME NULL,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
          revokedAt DATETIME NULL,
          INDEX IX_ApiKeys_keyHash (keyHash),
          INDEX IX_ApiKeys_developerId (developerId)
        );
      `);

      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS ApiKeyLogs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          keyId INT NOT NULL,
          endpoint VARCHAR(255) NOT NULL,
          ipAddress VARCHAR(50) NULL,
          userAgent VARCHAR(255) NULL,
          statusCode INT NOT NULL,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          INDEX IX_ApiKeyLogs_keyId (keyId)
        );
      `);
      this.tablesInitialized = true;
    } catch (error: any) {
      console.error('Failed to create ApiKeys tables:', error.message);
    }
  }

  /** Bảng Developers chưa được tạo bằng migration thì báo rõ, không đoán thay. */
  private rethrowMissingDevelopersTable(error: any): never {
    if (error?.code === 'ER_NO_SUCH_TABLE' || /Developers' doesn't exist/i.test(error?.message || '')) {
      throw new ServiceUnavailableException(
        'Bảng Developers chưa có trong database. Chạy migration database/migrations/2026_add_api_key_developers.sql trước khi dùng khóa API.',
      );
    }
    throw error;
  }

  /**
   * Tài khoản sở hữu developerId. Trả null nếu developerId không có trong bảng
   * Developers, developer bị vô hiệu hóa, hoặc tài khoản sở hữu không còn.
   */
  private async findDeveloperOwner(pool: IDbPool, developerId: string): Promise<ApiKeyOwner | null> {
    try {
      const result = await pool
        .request()
        .input('developerId', sql.VarChar, developerId)
        .query(`
          SELECT u.id, u.username, u.role
          FROM Developers d
          JOIN Users u ON u.id = d.userId
          WHERE d.id = @developerId AND d.status = 'active'
          LIMIT 1
        `);
      const row = result.recordset[0];
      return row ? { id: Number(row.id), username: row.username, role: row.role } : null;
    } catch (error: any) {
      this.rethrowMissingDevelopersTable(error);
    }
  }

  /**
   * Đọc một khóa kèm id tài khoản sở hữu, rồi kiểm tra người gọi có quyền với khóa đó:
   * quản trị viên được mọi khóa, người dùng chỉ được khóa của developer thuộc chính mình.
   */
  private async getAccessibleKey(pool: IDbPool, id: number, actor: ApiKeyActor) {
    let result;
    try {
      result = await pool
        .request()
        .input('id', sql.Int, id)
        .query(`
          SELECT k.*, d.userId AS ownerUserId
          FROM ApiKeys k
          LEFT JOIN Developers d ON d.id = k.developerId
          WHERE k.id = @id
          LIMIT 1
        `);
    } catch (error: any) {
      this.rethrowMissingDevelopersTable(error);
    }

    const key = result.recordset[0];
    if (!key) {
      throw new NotFoundException(`API key with ID ${id} not found.`);
    }
    if (!isAdminUser(actor) && Number(key.ownerUserId) !== Number(actor.id)) {
      throw new ForbiddenException('Bạn không có quyền thao tác trên khóa API của người khác.');
    }
    return key;
  }

  /**
   * Generates a new API Key for a developer account. Chỉ quản trị viên gọi được (AdminAuthGuard).
   * developerId phải có sẵn trong bảng Developers (tạo trực tiếp trong database).
   * Returns the raw API key ONLY ONCE.
   */
  async generateApiKey(dto: CreateApiKeyDto): Promise<{ apiKey: string; record: Omit<ApiKeyRecord, 'keyHash'> }> {
    await this.ensureTablesExist();
    const pool = await this.getPool();

    const developerId = dto.developerId.trim();
    const owner = await this.findDeveloperOwner(pool, developerId);
    if (!owner) {
      throw new NotFoundException(
        `developerId '${developerId}' không có trong bảng Developers hoặc đang bị vô hiệu hóa. developerId chỉ được tạo trực tiếp trong database.`,
      );
    }

    const { rawKey, keyPrefix, keyHash } = generateRawApiKey();

    // Enforce max 3 months (90 days) validity constraint
    const maxExpiry = new Date();
    maxExpiry.setDate(maxExpiry.getDate() + 90);

    let expiresAtDate: Date;
    if (dto.expiresAt) {
      const requestedExpiry = new Date(dto.expiresAt);
      if (requestedExpiry <= new Date()) {
        throw new BadRequestException('Thời hạn khóa API phải ở tương lai.');
      }
      expiresAtDate = requestedExpiry > maxExpiry ? maxExpiry : requestedExpiry;
    } else {
      expiresAtDate = maxExpiry; // Default to max 3 months
    }

    try {
      const result = await pool
        .request()
        .input('developerId', sql.VarChar, developerId)
        .input('name', sql.NVarChar, dto.name)
        .input('keyPrefix', sql.NVarChar, keyPrefix)
        .input('keyHash', sql.NVarChar, keyHash)
        .input('status', sql.NVarChar, 'active')
        .input('expiresAt', sql.DateTime, expiresAtDate)
        .query(`
          INSERT INTO ApiKeys (developerId, name, keyPrefix, keyHash, status, expiresAt, createdAt)
          VALUES (@developerId, @name, @keyPrefix, @keyHash, @status, @expiresAt, NOW())
        `);

      const createdRes = await pool
        .request()
        .input('id', sql.Int, result.insertId)
        .query('SELECT * FROM ApiKeys WHERE id = @id');
      const created: ApiKeyRecord = createdRes.recordset[0];
      this.inMemoryCache.set(keyHash, created);

      const { keyHash: _, ...recordWithoutHash } = created;
      return {
        apiKey: rawKey,
        record: recordWithoutHash,
      };
    } catch (error: any) {
      throw new InternalServerErrorException(`Could not generate API Key: ${error.message}`);
    }
  }

  /**
   * Verifies an incoming raw API key against database/cache.
   */
  async verifyApiKey(rawKey: string): Promise<ApiKeyValidationResult> {
    if (!isValidApiKeyFormat(rawKey)) {
      return {
        isValid: false,
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Invalid API key format. API keys must strictly start with prefix "flapikey-".',
      };
    }

    const keyHash = hashApiKey(rawKey);

    // 1. Check in-memory cache first
    let record = this.inMemoryCache.get(keyHash);

    // 2. Query database if not in cache
    if (!record) {
      const pool = await this.getPool();
      await this.ensureTablesExist();
      const result = await pool
        .request()
        .input('keyHash', sql.NVarChar, keyHash)
        .query('SELECT * FROM ApiKeys WHERE keyHash = @keyHash LIMIT 1');

      if (result.recordset.length > 0) {
        record = result.recordset[0] as ApiKeyRecord;
        this.inMemoryCache.set(keyHash, record);
      }
    }

    if (!record) {
      return {
        isValid: false,
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Invalid API Key provided.',
      };
    }

    if (record.status === 'revoked') {
      return {
        isValid: false,
        statusCode: 403,
        error: 'Forbidden',
        message: 'This API Key has been revoked.',
      };
    }

    if (record.expiresAt && new Date(record.expiresAt) < new Date()) {
      return {
        isValid: false,
        statusCode: 403,
        error: 'Forbidden',
        message: 'This API Key has expired.',
      };
    }

    // Update lastUsedAt asynchronously
    this.updateLastUsedAt(record.id, keyHash).catch(() => {});

    return {
      isValid: true,
      keyRecord: record,
    };
  }

  /**
   * Tài khoản mà request bằng khóa API được chạy dưới quyền: chủ của developerId
   * trong bảng Developers. Trả null nếu developer không còn hợp lệ.
   */
  async resolveKeyOwner(keyRecord: ApiKeyRecord): Promise<ApiKeyOwner | null> {
    const pool = await this.getPool();
    return this.findDeveloperOwner(pool, keyRecord.developerId);
  }

  /**
   * Updates lastUsedAt timestamp for the specified key
   */
  private async updateLastUsedAt(keyId: number, keyHash: string) {
    const now = new Date();
    const cached = this.inMemoryCache.get(keyHash);
    if (cached) {
      cached.lastUsedAt = now;
    }

    const pool = await poolPromise;
    if (pool) {
      try {
        await pool
          .request()
          .input('id', sql.Int, keyId)
          .input('lastUsedAt', sql.DateTime, now)
          .query('UPDATE ApiKeys SET lastUsedAt = @lastUsedAt WHERE id = @id');
      } catch (err: any) {
        // ignore update errors
      }
    }
  }

  /**
   * Revokes an active API key by ID (quản trị viên: mọi khóa; người dùng: khóa của mình).
   */
  async revokeApiKey(id: number, actor: ApiKeyActor): Promise<Omit<ApiKeyRecord, 'keyHash'>> {
    const pool = await this.getPool();
    await this.getAccessibleKey(pool, id, actor);

    try {
      await pool
        .request()
        .input('id', sql.Int, id)
        .input('revokedAt', sql.DateTime, new Date())
        .query(`
          UPDATE ApiKeys
          SET status = 'revoked', revokedAt = @revokedAt
          WHERE id = @id
        `);

      const updatedRes = await pool
        .request()
        .input('id', sql.Int, id)
        .query('SELECT * FROM ApiKeys WHERE id = @id');
      const updated: ApiKeyRecord = updatedRes.recordset[0];
      this.inMemoryCache.set(updated.keyHash, updated);
      const { keyHash: _, ...rest } = updated;
      return rest;
    } catch (error: any) {
      throw new InternalServerErrorException(`Could not revoke API Key: ${error.message}`);
    }
  }

  /**
   * Lists all API keys associated with a developer ID
   * (quản trị viên: mọi developer; người dùng: chỉ developer thuộc chính mình).
   */
  async listDeveloperApiKeys(developerId: string, actor: ApiKeyActor): Promise<Omit<ApiKeyRecord, 'keyHash'>[]> {
    const pool = await this.getPool();
    await this.ensureTablesExist();

    const request = pool.request().input('developerId', sql.VarChar, developerId);
    let query = `
      SELECT ${KEY_PUBLIC_COLUMNS}
      FROM ApiKeys k
      WHERE k.developerId = @developerId
    `;
    if (!isAdminUser(actor)) {
      request.input('userId', sql.Int, Number(actor.id));
      query += ' AND k.developerId IN (SELECT d.id FROM Developers d WHERE d.userId = @userId)';
    }
    query += ' ORDER BY k.createdAt DESC';

    try {
      const result = await request.query(query);
      return result.recordset;
    } catch (error: any) {
      this.rethrowMissingDevelopersTable(error);
    }
  }

  /**
   * Deletes an API key by ID (quản trị viên: mọi khóa; người dùng: khóa của mình).
   */
  async deleteApiKey(id: number, actor: ApiKeyActor): Promise<{ success: boolean; message: string }> {
    const pool = await this.getPool();
    const key = await this.getAccessibleKey(pool, id, actor);

    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM ApiKeys WHERE id = @id LIMIT 1');

    if (result.rowsAffected[0] === 0) {
      throw new NotFoundException(`API key with ID ${id} not found`);
    }

    this.inMemoryCache.delete(key.keyHash);
    return { success: true, message: `API Key with ID ${id} deleted successfully.` };
  }

  /**
   * Logs usage of an API key
   */
  async logApiKeyUsage(
    keyId: number,
    endpoint: string,
    ipAddress: string,
    userAgent: string,
    statusCode: number,
  ) {
    const pool = await poolPromise;
    if (!pool) return;

    try {
      await pool
        .request()
        .input('keyId', sql.Int, keyId)
        .input('endpoint', sql.NVarChar, endpoint)
        .input('ipAddress', sql.NVarChar, ipAddress)
        .input('userAgent', sql.NVarChar, userAgent)
        .input('statusCode', sql.Int, statusCode)
        .query(`
          INSERT INTO ApiKeyLogs (keyId, endpoint, ipAddress, userAgent, statusCode, timestamp)
          VALUES (@keyId, @endpoint, @ipAddress, @userAgent, @statusCode, NOW())
        `);
    } catch (err: any) {
      // ignore logging errors to prevent affecting user requests
    }
  }

  /**
   * Retrieves usage logs (quản trị viên: mọi khóa; người dùng: chỉ khóa của mình).
   */
  async getUsageLogs(actor: ApiKeyActor, keyId?: number) {
    const pool = await this.getPool();
    const request = pool.request();
    const conditions: string[] = [];

    if (keyId) {
      request.input('keyId', sql.Int, keyId);
      conditions.push('l.keyId = @keyId');
    }
    if (!isAdminUser(actor)) {
      request.input('userId', sql.Int, Number(actor.id));
      conditions.push(`l.keyId IN (
        SELECT k.id FROM ApiKeys k JOIN Developers d ON d.id = k.developerId WHERE d.userId = @userId
      )`);
    }

    const query = `
      SELECT l.*
      FROM ApiKeyLogs l
      ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
      ORDER BY l.timestamp DESC
      LIMIT 100
    `;

    try {
      const result = await request.query(query);
      return result.recordset;
    } catch (error: any) {
      this.rethrowMissingDevelopersTable(error);
    }
  }
}
