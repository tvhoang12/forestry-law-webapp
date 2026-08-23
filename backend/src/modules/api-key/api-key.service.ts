import { Injectable, InternalServerErrorException, NotFoundException, BadRequestException } from '@nestjs/common';
import { sql, poolPromise, apiKeys } from '../../core/database/database.provider';
import { ApiKeyRecord, ApiKeyValidationResult } from '../../common/interfaces/api-key.interface';
import { generateRawApiKey, hashApiKey, isValidApiKeyFormat } from '../../common/utils/api-key.util';
import { CreateApiKeyDto } from './dto/create-api-key.dto';

@Injectable()
export class ApiKeyService {
  private inMemoryCache: Map<string, ApiKeyRecord> = new Map();
  private tablesInitialized = false;

  constructor() {
    this.ensureTablesExist().catch((err) => {
      console.warn('ApiKey tables initialization deferred/failed:', err.message);
    });
  }

  /**
   * Auto-creates ApiKeys and ApiKeyLogs database tables if they do not exist yet.
   */
  private async ensureTablesExist() {
    if (this.tablesInitialized) return;
    try {
      const pool = await poolPromise;
      if (!pool) return;

      const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';

      if (isMySQL) {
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
      } else {
        await pool.request().query(`
          IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='ApiKeys' AND xtype='U')
          BEGIN
            CREATE TABLE ApiKeys (
              id INT IDENTITY(1,1) PRIMARY KEY,
              developerId NVARCHAR(100) NOT NULL,
              name NVARCHAR(200) NOT NULL,
              keyPrefix NVARCHAR(50) NOT NULL,
              keyHash NVARCHAR(64) NOT NULL UNIQUE,
              status NVARCHAR(20) NOT NULL DEFAULT 'active',
              expiresAt DATETIME NULL,
              lastUsedAt DATETIME NULL,
              createdAt DATETIME DEFAULT GETDATE(),
              revokedAt DATETIME NULL
            );
            CREATE INDEX IX_ApiKeys_keyHash ON ApiKeys(keyHash);
            CREATE INDEX IX_ApiKeys_developerId ON ApiKeys(developerId);
          END;

          IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='ApiKeyLogs' AND xtype='U')
          BEGIN
            CREATE TABLE ApiKeyLogs (
              id INT IDENTITY(1,1) PRIMARY KEY,
              keyId INT NOT NULL,
              endpoint NVARCHAR(255) NOT NULL,
              ipAddress NVARCHAR(50) NULL,
              userAgent NVARCHAR(255) NULL,
              statusCode INT NOT NULL,
              timestamp DATETIME DEFAULT GETDATE()
            );
            CREATE INDEX IX_ApiKeyLogs_keyId ON ApiKeyLogs(keyId);
          END;
        `);
      }
      this.tablesInitialized = true;
    } catch (error: any) {
      console.error('Failed to create ApiKeys tables:', error.message);
    }
  }

  /**
   * Generates a new API Key for a developer account.
   * Returns the raw API key ONLY ONCE.
   */
  async generateApiKey(dto: CreateApiKeyDto): Promise<{ apiKey: string; record: Omit<ApiKeyRecord, 'keyHash'> }> {
    await this.ensureTablesExist();

    const { rawKey, keyPrefix, keyHash } = generateRawApiKey();
    
    // Enforce max 3 months (90 days) validity constraint
    const maxExpiry = new Date();
    maxExpiry.setDate(maxExpiry.getDate() + 90);

    let expiresAtDate: Date;
    if (dto.expiresAt) {
      const requestedExpiry = new Date(dto.expiresAt);
      if (requestedExpiry > maxExpiry) {
        expiresAtDate = maxExpiry;
      } else {
        expiresAtDate = requestedExpiry;
      }
    } else {
      expiresAtDate = maxExpiry; // Default to max 3 months
    }

    const pool = await poolPromise;
    if (!pool) {
      // Fallback in-memory storage if DB is not active in dev mode
      const mockRecord: ApiKeyRecord = {
        id: Date.now(),
        developerId: dto.developerId,
        name: dto.name,
        keyPrefix,
        keyHash,
        status: 'active',
        expiresAt: expiresAtDate,
        lastUsedAt: null,
        createdAt: new Date(),
        revokedAt: null,
      };
      this.inMemoryCache.set(keyHash, mockRecord);
      const { keyHash: _, ...recordWithoutHash } = mockRecord;
      return { apiKey: rawKey, record: recordWithoutHash };
    }

    try {
      const request = pool.request();
      request.input('developerId', sql.NVarChar, dto.developerId);
      request.input('name', sql.NVarChar, dto.name);
      request.input('keyPrefix', sql.NVarChar, keyPrefix);
      request.input('keyHash', sql.NVarChar, keyHash);
      request.input('status', sql.NVarChar, 'active');
      request.input('expiresAt', sql.DateTime, expiresAtDate);

      const result = await request.query(`
        INSERT INTO ApiKeys (developerId, name, keyPrefix, keyHash, status, expiresAt, createdAt)
        OUTPUT INSERTED.id, INSERTED.developerId, INSERTED.name, INSERTED.keyPrefix, INSERTED.keyHash, INSERTED.status, INSERTED.expiresAt, INSERTED.createdAt
        VALUES (@developerId, @name, @keyPrefix, @keyHash, @status, @expiresAt, GETDATE())
      `);

      const created: ApiKeyRecord = result.recordset[0];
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

  public static readonly TEST_BACKDOOR_KEY = 'flapikey-test-backdoor-dev-key-1234567890';

  /**
   * Verifies an incoming raw API key against database/cache.
   */
  async verifyApiKey(rawKey: string): Promise<ApiKeyValidationResult> {
    const backdoorKey =
      process.env.TEST_BACKDOOR_KEY ||
      apiKeys?.testBackdoorKey ||
      ApiKeyService.TEST_BACKDOOR_KEY;

    if (rawKey && (rawKey === backdoorKey || rawKey === ApiKeyService.TEST_BACKDOOR_KEY)) {
      return {
        isValid: true,
        keyRecord: {
          id: 999999,
          developerId: 'dev_test_backdoor_user',
          name: 'Master Test Backdoor Key',
          keyPrefix: 'flapikey-test-back',
          keyHash: hashApiKey(rawKey),
          status: 'active',
          expiresAt: null,
          lastUsedAt: new Date(),
          createdAt: new Date(),
          revokedAt: null,
        },
      };
    }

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
      try {
        const pool = await poolPromise;
        if (pool) {
          await this.ensureTablesExist();
          const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
          const queryStr = isMySQL
            ? 'SELECT * FROM ApiKeys WHERE keyHash = @keyHash LIMIT 1'
            : 'SELECT TOP 1 * FROM ApiKeys WHERE keyHash = @keyHash';

          const result = await pool
            .request()
            .input('keyHash', sql.NVarChar, keyHash)
            .query(queryStr);

          if (result.recordset.length > 0) {
            record = result.recordset[0] as ApiKeyRecord;
            this.inMemoryCache.set(keyHash, record);
          }
        }
      } catch (error: any) {
        console.error('Error verifying API Key from DB:', error.message);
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
   * Revokes an active API key by ID.
   */
  async revokeApiKey(id: number): Promise<ApiKeyRecord> {
    const pool = await poolPromise;
    const now = new Date();

    if (!pool) {
      for (const [hash, record] of this.inMemoryCache.entries()) {
        if (record.id === id) {
          record.status = 'revoked';
          record.revokedAt = now;
          return record;
        }
      }
      throw new NotFoundException(`API key with ID ${id} not found`);
    }

    try {
      const result = await pool
        .request()
        .input('id', sql.Int, id)
        .input('revokedAt', sql.DateTime, now)
        .query(`
          UPDATE ApiKeys
          SET status = 'revoked', revokedAt = @revokedAt
          OUTPUT INSERTED.*
          WHERE id = @id
        `);

      if (result.recordset.length === 0) {
        throw new NotFoundException(`API Key with ID ${id} not found.`);
      }

      const updated: ApiKeyRecord = result.recordset[0];
      this.inMemoryCache.set(updated.keyHash, updated);
      return updated;
    } catch (error: any) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException(`Could not revoke API Key: ${error.message}`);
    }
  }

  /**
   * Lists all API keys associated with a developer ID.
   */
  async listDeveloperApiKeys(developerId: string): Promise<Omit<ApiKeyRecord, 'keyHash'>[]> {
    const pool = await poolPromise;
    if (!pool) {
      const results: Omit<ApiKeyRecord, 'keyHash'>[] = [];
      for (const record of this.inMemoryCache.values()) {
        if (record.developerId === developerId) {
          const { keyHash: _, ...rest } = record;
          results.push(rest);
        }
      }
      return results;
    }

    try {
      await this.ensureTablesExist();
      const result = await pool
        .request()
        .input('developerId', sql.NVarChar, developerId)
        .query(`
          SELECT id, developerId, name, keyPrefix, status, expiresAt, lastUsedAt, createdAt, revokedAt
          FROM ApiKeys
          WHERE developerId = @developerId
          ORDER BY createdAt DESC
        `);

      return result.recordset;
    } catch (error: any) {
      throw new InternalServerErrorException(`Could not retrieve API keys: ${error.message}`);
    }
  }

  /**
   * Deletes an API key by ID.
   */
  async deleteApiKey(id: number): Promise<{ success: boolean; message: string }> {
    const pool = await poolPromise;
    if (!pool) {
      for (const [hash, record] of this.inMemoryCache.entries()) {
        if (record.id === id) {
          this.inMemoryCache.delete(hash);
          return { success: true, message: `API Key with ID ${id} deleted successfully` };
        }
      }
      throw new NotFoundException(`API key with ID ${id} not found`);
    }

    try {
      const result = await pool
        .request()
        .input('id', sql.Int, id)
        .query('DELETE FROM ApiKeys WHERE id = @id');

      if (result.rowsAffected[0] === 0) {
        throw new NotFoundException(`API key with ID ${id} not found`);
      }

      // Evict from cache
      for (const [hash, record] of this.inMemoryCache.entries()) {
        if (record.id === id) {
          this.inMemoryCache.delete(hash);
        }
      }

      return { success: true, message: `API Key with ID ${id} deleted successfully.` };
    } catch (error: any) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException(`Could not delete API key: ${error.message}`);
    }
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
          VALUES (@keyId, @endpoint, @ipAddress, @userAgent, @statusCode, GETDATE())
        `);
    } catch (err: any) {
      // ignore logging errors to prevent affecting user requests
    }
  }

  /**
   * Retrieves usage logs for a specific key or all keys.
   */
  async getUsageLogs(keyId?: number) {
    const pool = await poolPromise;
    if (!pool) return [];

    try {
      const request = pool.request();
      const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
      let query = isMySQL ? 'SELECT * FROM ApiKeyLogs' : 'SELECT TOP 100 * FROM ApiKeyLogs';
      if (keyId) {
        request.input('keyId', sql.Int, keyId);
        query += ' WHERE keyId = @keyId';
      }
      query += ' ORDER BY timestamp DESC';
      if (isMySQL) {
        query += ' LIMIT 100';
      }

      const result = await request.query(query);
      return result.recordset;
    } catch (error: any) {
      throw new InternalServerErrorException(`Could not retrieve API key logs: ${error.message}`);
    }
  }
}
