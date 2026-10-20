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
var SubscriptionService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionService = void 0;
const common_1 = require("@nestjs/common");
const database_provider_1 = require("../../core/database/database.provider");
const ai_quota_exception_1 = require("../../common/exceptions/ai-quota.exception");
const upgrade_subscription_dto_1 = require("./dto/upgrade-subscription.dto");
let SubscriptionService = SubscriptionService_1 = class SubscriptionService {
    constructor() {
        this.inMemorySubscriptions = new Map();
        this.inMemoryDailyUsage = new Map();
        this.tablesInitialized = false;
        this.ensureTablesExist().catch((err) => {
            console.warn('UserSubscriptions tables initialization deferred/failed:', err.message);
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
          CREATE TABLE IF NOT EXISTS UserSubscriptions (
            id INT AUTO_INCREMENT PRIMARY KEY,
            userId INT NOT NULL UNIQUE,
            plan VARCHAR(20) NOT NULL DEFAULT 'free',
            planType VARCHAR(20) NOT NULL DEFAULT 'personal',
            monthlyPrice DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            dailyQueryLimit INT NOT NULL DEFAULT 10,
            status VARCHAR(20) NOT NULL DEFAULT 'active',
            startDate DATETIME DEFAULT CURRENT_TIMESTAMP,
            expiresAt DATETIME NULL,
            createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
            updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX IX_UserSubscriptions_userId (userId)
          );
        `);
                await pool.request().query(`
          CREATE TABLE IF NOT EXISTS UserDailyUsage (
            id INT AUTO_INCREMENT PRIMARY KEY,
            userId INT NOT NULL,
            usageDate DATE NOT NULL,
            queryCount INT NOT NULL DEFAULT 0,
            updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT UQ_User_UsageDate UNIQUE(userId, usageDate),
            INDEX IX_UserDailyUsage_user_date (userId, usageDate)
          );
        `);
            }
            else {
                await pool.request().query(`
          IF OBJECT_ID(N'[dbo].[UserSubscriptions]', N'U') IS NULL
          BEGIN
            CREATE TABLE UserSubscriptions (
              id INT IDENTITY(1,1) PRIMARY KEY,
              userId INT NOT NULL UNIQUE,
              [plan] NVARCHAR(20) NOT NULL DEFAULT 'free',
              planType NVARCHAR(20) NOT NULL DEFAULT 'personal',
              monthlyPrice DECIMAL(10,2) NOT NULL DEFAULT 0.00,
              dailyQueryLimit INT NOT NULL DEFAULT 10,
              status NVARCHAR(20) NOT NULL DEFAULT 'active',
              startDate DATETIME DEFAULT GETDATE(),
              expiresAt DATETIME NULL,
              createdAt DATETIME DEFAULT GETDATE(),
              updatedAt DATETIME DEFAULT GETDATE()
            );
            CREATE INDEX IX_UserSubscriptions_userId ON UserSubscriptions(userId);
          END;

          IF OBJECT_ID(N'[dbo].[UserDailyUsage]', N'U') IS NULL
          BEGIN
            CREATE TABLE UserDailyUsage (
              id INT IDENTITY(1,1) PRIMARY KEY,
              userId INT NOT NULL,
              usageDate DATE NOT NULL,
              queryCount INT NOT NULL DEFAULT 0,
              updatedAt DATETIME DEFAULT GETDATE(),
              CONSTRAINT UQ_User_UsageDate UNIQUE(userId, usageDate)
            );
            CREATE INDEX IX_UserDailyUsage_user_date ON UserDailyUsage(userId, usageDate);
          END;
        `);
            }
            this.tablesInitialized = true;
        }
        catch (error) {
            console.error('Failed to create UserSubscriptions tables:', error.message);
        }
    }
    async getUserSubscription(userId) {
        if (userId === 999999) {
            const businessConfig = SubscriptionService_1.PLANS.business;
            return {
                id: 999999,
                userId: 999999,
                plan: businessConfig.plan,
                planType: businessConfig.planType,
                monthlyPrice: 0,
                dailyQueryLimit: -1,
                status: 'active',
                startDate: new Date(),
                expiresAt: null,
            };
        }
        await this.ensureTablesExist();
        const freeConfig = SubscriptionService_1.PLANS.free;
        const defaultRecord = {
            id: Date.now(),
            userId,
            plan: freeConfig.plan,
            planType: freeConfig.planType,
            monthlyPrice: freeConfig.price,
            dailyQueryLimit: freeConfig.dailyLimit,
            status: 'active',
            startDate: new Date(),
            expiresAt: null,
        };
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            if (!this.inMemorySubscriptions.has(userId)) {
                this.inMemorySubscriptions.set(userId, defaultRecord);
            }
            return this.inMemorySubscriptions.get(userId);
        }
        try {
            const result = await pool
                .request()
                .input('userId', database_provider_1.sql.Int, userId)
                .query('SELECT * FROM UserSubscriptions WHERE userId = @userId');
            if (result.recordset.length === 0) {
                await pool
                    .request()
                    .input('userId', database_provider_1.sql.Int, userId)
                    .input('plan', database_provider_1.sql.NVarChar, freeConfig.plan)
                    .input('planType', database_provider_1.sql.NVarChar, freeConfig.planType)
                    .input('monthlyPrice', database_provider_1.sql.Decimal(10, 2), freeConfig.price)
                    .input('dailyQueryLimit', database_provider_1.sql.Int, freeConfig.dailyLimit)
                    .input('status', database_provider_1.sql.NVarChar, 'active')
                    .query(`
            INSERT INTO UserSubscriptions (userId, \`plan\`, planType, monthlyPrice, dailyQueryLimit, status, startDate, expiresAt, createdAt, updatedAt)
            VALUES (@userId, @plan, @planType, @monthlyPrice, @dailyQueryLimit, @status, NOW(), NULL, NOW(), NOW())
          `);
                const createdRes = await pool
                    .request()
                    .input('userId', database_provider_1.sql.Int, userId)
                    .query('SELECT * FROM UserSubscriptions WHERE userId = @userId LIMIT 1');
                return createdRes.recordset[0] || defaultRecord;
            }
            return result.recordset[0];
        }
        catch (error) {
            console.warn('DB query error in getUserSubscription (falling back to default free plan):', error.message);
            if (!this.inMemorySubscriptions.has(userId)) {
                this.inMemorySubscriptions.set(userId, defaultRecord);
            }
            return this.inMemorySubscriptions.get(userId);
        }
    }
    async upgradeSubscription(userId, plan) {
        const config = SubscriptionService_1.PLANS[plan];
        if (!config) {
            throw new common_1.BadRequestException('Gói cước không hợp lệ.');
        }
        const startDate = new Date();
        const expiresAt = config.price > 0 ? new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000) : null;
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            const record = {
                id: Date.now(),
                userId,
                plan: config.plan,
                planType: config.planType,
                monthlyPrice: config.price,
                dailyQueryLimit: config.dailyLimit,
                status: 'active',
                startDate,
                expiresAt,
            };
            this.inMemorySubscriptions.set(userId, record);
            return {
                message: `Đã nâng cấp gói cước thành công lên: ${config.description}`,
                subscription: record,
            };
        }
        try {
            const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
            if (isMySQL) {
                await pool
                    .request()
                    .input('userId', database_provider_1.sql.Int, userId)
                    .input('plan', database_provider_1.sql.NVarChar, config.plan)
                    .input('planType', database_provider_1.sql.NVarChar, config.planType)
                    .input('monthlyPrice', database_provider_1.sql.Decimal(10, 2), config.price)
                    .input('dailyQueryLimit', database_provider_1.sql.Int, config.dailyLimit)
                    .input('startDate', database_provider_1.sql.DateTime, startDate)
                    .input('expiresAt', database_provider_1.sql.DateTime, expiresAt)
                    .query(`
            INSERT INTO UserSubscriptions (userId, \`plan\`, planType, monthlyPrice, dailyQueryLimit, status, startDate, expiresAt, createdAt, updatedAt)
            VALUES (@userId, @plan, @planType, @monthlyPrice, @dailyQueryLimit, 'active', @startDate, @expiresAt, NOW(), NOW())
            ON DUPLICATE KEY UPDATE
              \`plan\` = VALUES(\`plan\`),
              planType = VALUES(planType),
              monthlyPrice = VALUES(monthlyPrice),
              dailyQueryLimit = VALUES(dailyQueryLimit),
              status = 'active',
              startDate = VALUES(startDate),
              expiresAt = VALUES(expiresAt),
              updatedAt = NOW()
          `);
                const fetchedRes = await pool
                    .request()
                    .input('userId', database_provider_1.sql.Int, userId)
                    .query('SELECT * FROM UserSubscriptions WHERE userId = @userId LIMIT 1');
                return {
                    message: `Đăng ký/Nâng cấp gói cước thành công: ${config.description}`,
                    subscription: fetchedRes.recordset[0],
                };
            }
            else {
                const query = `
          IF EXISTS (SELECT 1 FROM UserSubscriptions WHERE userId = @userId)
          BEGIN
            UPDATE UserSubscriptions
            SET [plan] = @plan,
                planType = @planType,
                monthlyPrice = @monthlyPrice,
                dailyQueryLimit = @dailyQueryLimit,
                status = 'active',
                startDate = @startDate,
                expiresAt = @expiresAt,
                updatedAt = GETDATE()
            OUTPUT INSERTED.*
            WHERE userId = @userId;
          END
          ELSE
          BEGIN
            INSERT INTO UserSubscriptions (userId, [plan], planType, monthlyPrice, dailyQueryLimit, status, startDate, expiresAt)
            OUTPUT INSERTED.*
            VALUES (@userId, @plan, @planType, @monthlyPrice, @dailyQueryLimit, 'active', @startDate, @expiresAt);
          END
        `;
                const result = await pool
                    .request()
                    .input('userId', database_provider_1.sql.Int, userId)
                    .input('plan', database_provider_1.sql.NVarChar, config.plan)
                    .input('planType', database_provider_1.sql.NVarChar, config.planType)
                    .input('monthlyPrice', database_provider_1.sql.Decimal(10, 2), config.price)
                    .input('dailyQueryLimit', database_provider_1.sql.Int, config.dailyLimit)
                    .input('startDate', database_provider_1.sql.DateTime, startDate)
                    .input('expiresAt', database_provider_1.sql.DateTime, expiresAt)
                    .query(query);
                return {
                    message: `Đăng ký/Nâng cấp gói cước thành công: ${config.description}`,
                    subscription: result.recordset[0],
                };
            }
        }
        catch (error) {
            console.error('Error upgrading subscription:', error.message);
            throw new common_1.InternalServerErrorException('Lỗi khi nâng cấp gói cước.');
        }
    }
    async getTodayUsage(userId) {
        await this.ensureTablesExist();
        const todayStr = new Date().toISOString().split('T')[0];
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            const key = `${userId}:${todayStr}`;
            return this.inMemoryDailyUsage.get(key) || 0;
        }
        try {
            const result = await pool
                .request()
                .input('userId', database_provider_1.sql.Int, userId)
                .input('usageDate', database_provider_1.sql.Date, todayStr)
                .query('SELECT queryCount FROM UserDailyUsage WHERE userId = @userId AND usageDate = @usageDate LIMIT 1');
            if (result.recordset.length === 0) {
                return 0;
            }
            return result.recordset[0].queryCount;
        }
        catch (error) {
            console.error('Error fetching today usage:', error.message);
            return 0;
        }
    }
    async checkAndIncrementUsage(userId) {
        const sub = await this.getUserSubscription(userId);
        const now = new Date();
        if (sub.expiresAt && new Date(sub.expiresAt) < now) {
            await this.markExpired(userId);
            throw ai_quota_exception_1.AiQuotaException.subscriptionExpired(`Gói cước '${sub.plan.toUpperCase()}' của bạn đã hết hạn vào ngày ${new Date(sub.expiresAt).toLocaleDateString('vi-VN')}. Vui lòng gia hạn gói cước để tiếp tục sử dụng AI.`);
        }
        if (sub.status === 'expired') {
            throw ai_quota_exception_1.AiQuotaException.subscriptionExpired('Gói cước của bạn đang ở trạng thái hết hạn. Vui lòng gia hạn để tiếp tục dịch vụ.');
        }
        const todayStr = now.toISOString().split('T')[0];
        const usedToday = await this.getTodayUsage(userId);
        if (sub.dailyQueryLimit !== -1 && usedToday >= sub.dailyQueryLimit) {
            throw ai_quota_exception_1.AiQuotaException.quotaExceeded(`Bạn đã dùng hết ${usedToday}/${sub.dailyQueryLimit} câu hỏi AI trong ngày cho gói '${sub.plan.toUpperCase()}'. Vui lòng nâng cấp gói cước cao hơn hoặc quay lại vào ngày mai.`, sub.plan, sub.dailyQueryLimit, usedToday);
        }
        let newUsedCount = usedToday + 1;
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            const key = `${userId}:${todayStr}`;
            this.inMemoryDailyUsage.set(key, newUsedCount);
        }
        else {
            try {
                const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
                if (isMySQL) {
                    const incrementResult = await pool
                        .request()
                        .input('userId', database_provider_1.sql.Int, userId)
                        .input('usageDate', database_provider_1.sql.Date, todayStr)
                        .input('dailyLimit', database_provider_1.sql.Int, sub.dailyQueryLimit)
                        .query(`
              INSERT INTO UserDailyUsage (userId, usageDate, queryCount, updatedAt)
              VALUES (@userId, @usageDate, 1, NOW())
              ON DUPLICATE KEY UPDATE
                queryCount = IF(@dailyLimit = -1 OR queryCount < @dailyLimit, queryCount + 1, queryCount),
                updatedAt = IF(@dailyLimit = -1 OR queryCount < @dailyLimit, NOW(), updatedAt)
            `);
                    if (sub.dailyQueryLimit !== -1 && incrementResult.rowsAffected[0] === 0) {
                        throw ai_quota_exception_1.AiQuotaException.quotaExceeded(`Bạn đã dùng hết ${sub.dailyQueryLimit}/${sub.dailyQueryLimit} câu hỏi AI trong ngày cho gói '${sub.plan.toUpperCase()}'. Vui lòng quay lại vào ngày mai.`, sub.plan, sub.dailyQueryLimit, sub.dailyQueryLimit);
                    }
                    const usageResult = await pool
                        .request()
                        .input('userId', database_provider_1.sql.Int, userId)
                        .input('usageDate', database_provider_1.sql.Date, todayStr)
                        .query('SELECT queryCount FROM UserDailyUsage WHERE userId = @userId AND usageDate = @usageDate LIMIT 1');
                    const persistedCount = usageResult.recordset[0]?.queryCount;
                    if (Number.isInteger(persistedCount)) {
                        newUsedCount = persistedCount;
                    }
                }
                else {
                    await pool
                        .request()
                        .input('userId', database_provider_1.sql.Int, userId)
                        .input('usageDate', database_provider_1.sql.Date, todayStr)
                        .query(`
              IF EXISTS (SELECT 1 FROM UserDailyUsage WHERE userId = @userId AND usageDate = @usageDate)
              BEGIN
                UPDATE UserDailyUsage
                SET queryCount = queryCount + 1, updatedAt = GETDATE()
                WHERE userId = @userId AND usageDate = @usageDate;
              END
              ELSE
              BEGIN
                INSERT INTO UserDailyUsage (userId, usageDate, queryCount)
                VALUES (@userId, @usageDate, 1);
              END
            `);
                }
            }
            catch (err) {
                console.error('Error incrementing usage:', err.message);
            }
        }
        const remaining = sub.dailyQueryLimit === -1 ? 'unlimited' : sub.dailyQueryLimit - newUsedCount;
        return {
            plan: sub.plan,
            dailyLimit: sub.dailyQueryLimit,
            usedToday: newUsedCount,
            remaining,
        };
    }
    async markExpired(userId) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            const record = this.inMemorySubscriptions.get(userId);
            if (record)
                record.status = 'expired';
            return;
        }
        try {
            const isMySQL = (process.env.DB_TYPE || 'mysql').toLowerCase() === 'mysql';
            const updateSql = isMySQL
                ? "UPDATE UserSubscriptions SET status = 'expired', updatedAt = NOW() WHERE userId = @userId"
                : "UPDATE UserSubscriptions SET status = 'expired', updatedAt = GETDATE() WHERE userId = @userId";
            await pool
                .request()
                .input('userId', database_provider_1.sql.Int, userId)
                .query(updateSql);
        }
        catch (e) {
            console.error('Failed to mark subscription expired:', e.message);
        }
    }
};
exports.SubscriptionService = SubscriptionService;
SubscriptionService.PLANS = {
    [upgrade_subscription_dto_1.SubscriptionPlanEnum.FREE]: {
        plan: 'free',
        planType: 'personal',
        price: 0,
        dailyLimit: 10,
        description: 'Gói cá nhân Miễn phí: 10 câu hỏi/ngày',
    },
    [upgrade_subscription_dto_1.SubscriptionPlanEnum.PRO]: {
        plan: 'pro',
        planType: 'personal',
        price: 3,
        dailyLimit: 100,
        description: 'Gói cá nhân Pro ($3/tháng): 100 câu hỏi/ngày',
    },
    [upgrade_subscription_dto_1.SubscriptionPlanEnum.PREMIUM]: {
        plan: 'premium',
        planType: 'personal',
        price: 8,
        dailyLimit: 1000,
        description: 'Gói cá nhân Premium ($8/tháng): 1000 câu hỏi/ngày',
    },
    [upgrade_subscription_dto_1.SubscriptionPlanEnum.BUSINESS]: {
        plan: 'business',
        planType: 'business',
        price: 20,
        dailyLimit: -1,
        description: 'Gói doanh nghiệp ($20/tháng): Không giới hạn truy vấn',
    },
};
exports.SubscriptionService = SubscriptionService = SubscriptionService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [])
], SubscriptionService);
//# sourceMappingURL=subscription.service.js.map