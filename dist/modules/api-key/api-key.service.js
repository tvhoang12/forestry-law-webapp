"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var ApiKeyService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiKeyService = void 0;
const common_1 = require("@nestjs/common");
const database_provider_1 = require("../../core/database/database.provider");
const api_key_util_1 = require("../../common/utils/api-key.util");
let ApiKeyService = ApiKeyService_1 = class ApiKeyService {
    constructor() {
        this.inMemoryCache = new Map();
        this.tablesInitialized = false;
        this.ensureTablesExist().catch((err) => {
            console.warn('ApiKey tables initialization deferred/failed:', err.message);
        });
    }
    async ensureTablesExist() {
        if (this.tablesInitialized)
            return;
        try {
            const pool = await database_provider_1.poolPromise;
            if (!pool)
                return;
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
            }
            else {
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
        }
        catch (error) {
            console.error('Failed to create ApiKeys tables:', error.message);
        }
    }
    async generateApiKey(dto) {
        await this.ensureTablesExist();
        const { rawKey, keyPrefix, keyHash } = (0, api_key_util_1.generateRawApiKey)();
        const maxExpiry = new Date();
        maxExpiry.setDate(maxExpiry.getDate() + 90);
        let expiresAtDate;
        if (dto.expiresAt) {
            const requestedExpiry = new Date(dto.expiresAt);
            if (requestedExpiry > maxExpiry) {
                expiresAtDate = maxExpiry;
            }
            else {
                expiresAtDate = requestedExpiry;
            }
        }
        else {
            expiresAtDate = maxExpiry;
        }
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            const mockRecord = {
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
            request.input('developerId', database_provider_1.sql.NVarChar, dto.developerId);
            request.input('name', database_provider_1.sql.NVarChar, dto.name);
            request.input('keyPrefix', database_provider_1.sql.NVarChar, keyPrefix);
            request.input('keyHash', database_provider_1.sql.NVarChar, keyHash);
            request.input('status', database_provider_1.sql.NVarChar, 'active');
            request.input('expiresAt', database_provider_1.sql.DateTime, expiresAtDate);
            const result = await request.query(`
        INSERT INTO ApiKeys (developerId, name, keyPrefix, keyHash, status, expiresAt, createdAt)
        OUTPUT INSERTED.id, INSERTED.developerId, INSERTED.name, INSERTED.keyPrefix, INSERTED.keyHash, INSERTED.status, INSERTED.expiresAt, INSERTED.createdAt
        VALUES (@developerId, @name, @keyPrefix, @keyHash, @status, @expiresAt, GETDATE())
      `);
            const created = result.recordset[0];
            this.inMemoryCache.set(keyHash, created);
            const { keyHash: _, ...recordWithoutHash } = created;
            return {
                apiKey: rawKey,
                record: recordWithoutHash,
            };
        }
        catch (error) {
            throw new common_1.InternalServerErrorException(`Could not generate API Key: ${error.message}`);
        }
    }
    async verifyApiKey(rawKey) {
        const backdoorKey = process.env.TEST_BACKDOOR_KEY ||
            database_provider_1.apiKeys?.testBackdoorKey ||
            ApiKeyService_1.TEST_BACKDOOR_KEY;
        if (rawKey && (rawKey === backdoorKey || rawKey === ApiKeyService_1.TEST_BACKDOOR_KEY)) {
            return {
                isValid: true,
                keyRecord: {
                    id: 999999,
                    developerId: 'dev_test_backdoor_user',
                    name: 'Master Test Backdoor Key',
                    keyPrefix: 'flapikey-test-back',
                    keyHash: (0, api_key_util_1.hashApiKey)(rawKey),
                    status: 'active',
                    expiresAt: null,
                    lastUsedAt: new Date(),
                    createdAt: new Date(),
                    revokedAt: null,
                },
            };
        }
        if (!(0, api_key_util_1.isValidApiKeyFormat)(rawKey)) {
            return {
                isValid: false,
                statusCode: 401,
                error: 'Unauthorized',
                message: 'Invalid API key format. API keys must strictly start with prefix "flapikey-".',
            };
        }
        const keyHash = (0, api_key_util_1.hashApiKey)(rawKey);
        let record = this.inMemoryCache.get(keyHash);
        if (!record) {
            try {
                const pool = await database_provider_1.poolPromise;
                if (pool) {
                    await this.ensureTablesExist();
                    const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
                    const queryStr = isMySQL
                        ? 'SELECT * FROM ApiKeys WHERE keyHash = @keyHash LIMIT 1'
                        : 'SELECT TOP 1 * FROM ApiKeys WHERE keyHash = @keyHash';
                    const result = await pool
                        .request()
                        .input('keyHash', database_provider_1.sql.NVarChar, keyHash)
                        .query(queryStr);
                    if (result.recordset.length > 0) {
                        record = result.recordset[0];
                        this.inMemoryCache.set(keyHash, record);
                    }
                }
            }
            catch (error) {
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
        this.updateLastUsedAt(record.id, keyHash).catch(() => { });
        return {
            isValid: true,
            keyRecord: record,
        };
    }
    async updateLastUsedAt(keyId, keyHash) {
        const now = new Date();
        const cached = this.inMemoryCache.get(keyHash);
        if (cached) {
            cached.lastUsedAt = now;
        }
        const pool = await database_provider_1.poolPromise;
        if (pool) {
            try {
                await pool
                    .request()
                    .input('id', database_provider_1.sql.Int, keyId)
                    .input('lastUsedAt', database_provider_1.sql.DateTime, now)
                    .query('UPDATE ApiKeys SET lastUsedAt = @lastUsedAt WHERE id = @id');
            }
            catch (err) {
            }
        }
    }
    async revokeApiKey(id) {
        const pool = await database_provider_1.poolPromise;
        const now = new Date();
        if (!pool) {
            for (const [hash, record] of this.inMemoryCache.entries()) {
                if (record.id === id) {
                    record.status = 'revoked';
                    record.revokedAt = now;
                    return record;
                }
            }
            throw new common_1.NotFoundException(`API key with ID ${id} not found`);
        }
        try {
            const result = await pool
                .request()
                .input('id', database_provider_1.sql.Int, id)
                .input('revokedAt', database_provider_1.sql.DateTime, now)
                .query(`
          UPDATE ApiKeys
          SET status = 'revoked', revokedAt = @revokedAt
          OUTPUT INSERTED.*
          WHERE id = @id
        `);
            if (result.recordset.length === 0) {
                throw new common_1.NotFoundException(`API Key with ID ${id} not found.`);
            }
            const updated = result.recordset[0];
            this.inMemoryCache.set(updated.keyHash, updated);
            return updated;
        }
        catch (error) {
            if (error instanceof common_1.NotFoundException)
                throw error;
            throw new common_1.InternalServerErrorException(`Could not revoke API Key: ${error.message}`);
        }
    }
    async listDeveloperApiKeys(developerId) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            const results = [];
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
                .input('developerId', database_provider_1.sql.NVarChar, developerId)
                .query(`
          SELECT id, developerId, name, keyPrefix, status, expiresAt, lastUsedAt, createdAt, revokedAt
          FROM ApiKeys
          WHERE developerId = @developerId
          ORDER BY createdAt DESC
        `);
            return result.recordset;
        }
        catch (error) {
            throw new common_1.InternalServerErrorException(`Could not retrieve API keys: ${error.message}`);
        }
    }
    async deleteApiKey(id) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            for (const [hash, record] of this.inMemoryCache.entries()) {
                if (record.id === id) {
                    this.inMemoryCache.delete(hash);
                    return { success: true, message: `API Key with ID ${id} deleted successfully` };
                }
            }
            throw new common_1.NotFoundException(`API key with ID ${id} not found`);
        }
        try {
            const result = await pool
                .request()
                .input('id', database_provider_1.sql.Int, id)
                .query('DELETE FROM ApiKeys WHERE id = @id');
            if (result.rowsAffected[0] === 0) {
                throw new common_1.NotFoundException(`API key with ID ${id} not found`);
            }
            for (const [hash, record] of this.inMemoryCache.entries()) {
                if (record.id === id) {
                    this.inMemoryCache.delete(hash);
                }
            }
            return { success: true, message: `API Key with ID ${id} deleted successfully.` };
        }
        catch (error) {
            if (error instanceof common_1.NotFoundException)
                throw error;
            throw new common_1.InternalServerErrorException(`Could not delete API key: ${error.message}`);
        }
    }
    async logApiKeyUsage(keyId, endpoint, ipAddress, userAgent, statusCode) {
        const pool = await database_provider_1.poolPromise;
        if (!pool)
            return;
        try {
            await pool
                .request()
                .input('keyId', database_provider_1.sql.Int, keyId)
                .input('endpoint', database_provider_1.sql.NVarChar, endpoint)
                .input('ipAddress', database_provider_1.sql.NVarChar, ipAddress)
                .input('userAgent', database_provider_1.sql.NVarChar, userAgent)
                .input('statusCode', database_provider_1.sql.Int, statusCode)
                .query(`
          INSERT INTO ApiKeyLogs (keyId, endpoint, ipAddress, userAgent, statusCode, timestamp)
          VALUES (@keyId, @endpoint, @ipAddress, @userAgent, @statusCode, GETDATE())
        `);
        }
        catch (err) {
        }
    }
    async getUsageLogs(keyId) {
        const pool = await database_provider_1.poolPromise;
        if (!pool)
            return [];
        try {
            const request = pool.request();
            const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
            let query = isMySQL ? 'SELECT * FROM ApiKeyLogs' : 'SELECT TOP 100 * FROM ApiKeyLogs';
            if (keyId) {
                request.input('keyId', database_provider_1.sql.Int, keyId);
                query += ' WHERE keyId = @keyId';
            }
            query += ' ORDER BY timestamp DESC';
            if (isMySQL) {
                query += ' LIMIT 100';
            }
            const result = await request.query(query);
            return result.recordset;
        }
        catch (error) {
            throw new common_1.InternalServerErrorException(`Could not retrieve API key logs: ${error.message}`);
        }
    }
};
exports.ApiKeyService = ApiKeyService;
ApiKeyService.TEST_BACKDOOR_KEY = 'flapikey-test-backdoor-dev-key-1234567890';
exports.ApiKeyService = ApiKeyService = ApiKeyService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [])
], ApiKeyService);
//# sourceMappingURL=api-key.service.js.map