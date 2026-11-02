import { Injectable, InternalServerErrorException, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { sql, poolPromise } from '../../core/database/database.provider';
import { AiQuotaException } from '../../common/exceptions/ai-quota.exception';
import { SubscriptionPlanEnum } from './dto/upgrade-subscription.dto';
import { MailService } from '../../core/mail/mail.service';

export interface UserSubscriptionRecord {
  id: number;
  userId: number;
  plan: string;
  planType: string;
  monthlyPrice: number;
  tokenBalance: number;
  totalTokensUsed: number;
  minTokenAsk: number;
  canProposeContent: boolean;
  status: 'active' | 'expired' | 'cancelled';
  startDate: Date;
  expiresAt: Date | null;
  isAdmin?: boolean;
  isUnlimited?: boolean;
}

export interface PlanConfigRecord {
  id?: number;
  code: string;
  name: string;
  price: number;
  currency: string;
  billingCycle: string;
  tokenQuota: number;
  minTokenAsk: number;
  canProposeContent: boolean;
  description: string;
  features: string[];
  isActive?: boolean;
  displayOrder?: number;
}

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);
  private tablesInitialized = false;

  public static readonly DEFAULT_PLANS: Record<string, PlanConfigRecord> = {
    free: {
      code: 'free',
      name: 'Gói Khởi Đầu (Free)',
      price: 0,
      currency: 'VND',
      billingCycle: 'monthly',
      tokenQuota: 10000,
      minTokenAsk: 50,
      canProposeContent: false,
      description: 'Trải nghiệm trợ lý pháp luật AI với hạn mức cơ bản ban đầu',
      features: [
        '10.000 Token AI tra cứu ban đầu',
        'Tra cứu điều khoản Luật Lâm nghiệp',
        'Trợ lý AI hỏi đáp tiêu chuẩn',
        'Chặn dưới câu hỏi: 50 token/lượt',
      ],
    },
    plus: {
      code: 'plus',
      name: 'Gói Plus',
      price: 49000,
      currency: 'VND',
      billingCycle: 'monthly',
      tokenQuota: 100000,
      minTokenAsk: 50,
      canProposeContent: false,
      description: 'Dành cho cá nhân có nhu cầu tra cứu thường xuyên với dung lượng token dồi dào',
      features: [
        '100.000 Token AI / tháng',
        'Trợ lý chuyên gia Qwen 3.5-4B tốc độ cao',
        'Tra cứu căn cứ pháp lý & trích dẫn văn bản',
        'Lưu trữ lịch sử chat & văn bản không giới hạn',
        'Chặn dưới câu hỏi: 50 token/lượt',
      ],
    },
    pro: {
      code: 'pro',
      name: 'Gói Pro',
      price: 149000,
      currency: 'VND',
      billingCycle: 'monthly',
      tokenQuota: 500000,
      minTokenAsk: 50,
      canProposeContent: true,
      description: 'Dành cho chuyên viên pháp lý, thẩm tra viên và người làm công tác lâm nghiệp',
      features: [
        '500.000 Token AI / tháng',
        '⭐ ĐẶC QUYỀN: Được đề xuất xét duyệt tin tức & tài liệu cho Admin',
        'Ưu tiên phân tích sâu hồ sơ & quy chuẩn xử phạt',
        'Phản hồi AI tốc độ cao & hỗ trợ 24/7',
        'Chặn dưới câu hỏi: 50 token/lượt',
      ],
    },
    max: {
      code: 'max',
      name: 'Gói Max',
      price: 299000,
      currency: 'VND',
      billingCycle: 'monthly',
      tokenQuota: 2000000,
      minTokenAsk: 50,
      canProposeContent: true,
      description: 'Dành cho doanh nghiệp lâm nghiệp, tổ chức và đoàn luật sư chuyên nghiệp',
      features: [
        '2.000.000 Token AI / tháng',
        '⭐ ĐẶC QUYỀN: Được đề xuất xét duyệt tin tức & tài liệu cho Admin',
        'Phân tích GraphRAG đa tác tử chuyên sâu',
        'Tải trích xuất tài liệu pháp lý định dạng cao cấp',
        'Hỗ trợ riêng qua kênh cố vấn pháp lý chuyên gia',
        'Chặn dưới câu hỏi: 50 token/lượt',
      ],
    },
    /*
    // =========================================================================
    // CẤU HÌNH GÓI CŨ (PREMIUM & BUSINESS) - ĐÃ COMMENT OUT THEO YÊU CẦU
    // =========================================================================
    premium: {
      code: 'premium',
      name: 'Gói Cá Nhân Premium (Legacy)',
      price: 8,
      currency: 'USD',
      billingCycle: 'monthly',
      tokenQuota: 1000000,
      minTokenAsk: 50,
      canProposeContent: true,
      description: 'Gói cá nhân Premium ($8/tháng): 1000 câu hỏi/ngày',
      features: [
        '1.000.000 Token AI / tháng',
        '1000 câu hỏi/ngày',
        'Phân tích văn bản nâng cao',
      ],
    },
    business: {
      code: 'business',
      name: 'Gói Doanh Nghiệp Business (Legacy)',
      price: 20,
      currency: 'USD',
      billingCycle: 'monthly',
      tokenQuota: 5000000,
      minTokenAsk: 50,
      canProposeContent: true,
      description: 'Gói doanh nghiệp ($20/tháng): Không giới hạn truy vấn',
      features: [
        '5.000.000 Token AI / tháng',
        'Không giới hạn truy vấn',
        'Hỗ trợ doanh nghiệp ưu tiên',
      ],
    },
    */
  };

  constructor() {
    this.ensureTablesExist().catch((err) => {
      this.logger.warn(`Subscription tables init notice: ${err.message}`);
    });
  }

  async ensureTablesExist(): Promise<void> {
    if (this.tablesInitialized) return;
    try {
      const pool = await poolPromise;
      if (!pool) return;

      // 1. SubscriptionPlans table
      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS \`SubscriptionPlans\` (
          \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`code\` VARCHAR(50) NOT NULL UNIQUE,
          \`name\` VARCHAR(100) NOT NULL,
          \`price\` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          \`currency\` VARCHAR(10) NOT NULL DEFAULT 'VND',
          \`billingCycle\` VARCHAR(20) NOT NULL DEFAULT 'monthly',
          \`tokenQuota\` INT NOT NULL DEFAULT 10000,
          \`minTokenAsk\` INT NOT NULL DEFAULT 50,
          \`canProposeContent\` BOOLEAN NOT NULL DEFAULT FALSE,
          \`description\` TEXT NULL,
          \`features\` JSON NULL,
          \`isActive\` BOOLEAN NOT NULL DEFAULT TRUE,
          \`displayOrder\` INT NOT NULL DEFAULT 0,
          \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX \`IX_SubscriptionPlans_code\` (\`code\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      // 2. SubscriptionOrders table
      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS \`SubscriptionOrders\` (
          \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`orderCode\` VARCHAR(100) NOT NULL UNIQUE,
          \`userId\` INT NOT NULL,
          \`planCode\` VARCHAR(50) NOT NULL,
          \`planName\` VARCHAR(100) NOT NULL,
          \`amount\` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          \`tokensGranted\` INT NOT NULL DEFAULT 0,
          \`paymentStatus\` VARCHAR(50) NOT NULL DEFAULT 'completed',
          \`paymentMethod\` VARCHAR(50) NOT NULL DEFAULT 'direct_activation',
          \`userEmail\` VARCHAR(255) NULL,
          \`notes\` TEXT NULL,
          \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          INDEX \`IX_SubscriptionOrders_userId\` (\`userId\`),
          INDEX \`IX_SubscriptionOrders_orderCode\` (\`orderCode\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      // 3. TokenUsageLogs table
      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS \`TokenUsageLogs\` (
          \`id\` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`userId\` INT NOT NULL,
          \`sessionId\` VARCHAR(128) NULL,
          \`promptTokens\` INT NOT NULL DEFAULT 0,
          \`completionTokens\` INT NOT NULL DEFAULT 0,
          \`totalTokens\` INT NOT NULL DEFAULT 0,
          \`tokensBefore\` INT NOT NULL DEFAULT 0,
          \`tokensAfter\` INT NOT NULL DEFAULT 0,
          \`model\` VARCHAR(100) NOT NULL DEFAULT 'Qwen/Qwen3.5-4B',
          \`userQuestion\` VARCHAR(1000) NULL,
          \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          INDEX \`IX_TokenUsageLogs_userId\` (\`userId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      // 4. Ensure UserSubscriptions table & columns
      await pool.request().query(`
        CREATE TABLE IF NOT EXISTS \`UserSubscriptions\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`userId\` INT NOT NULL UNIQUE,
          \`plan\` VARCHAR(50) NOT NULL DEFAULT 'free',
          \`planType\` VARCHAR(50) NOT NULL DEFAULT 'personal',
          \`monthlyPrice\` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          \`tokenBalance\` INT NOT NULL DEFAULT 10000,
          \`totalTokensUsed\` INT NOT NULL DEFAULT 0,
          \`minTokenAsk\` INT NOT NULL DEFAULT 50,
          \`canProposeContent\` BOOLEAN NOT NULL DEFAULT FALSE,
          \`dailyQueryLimit\` INT NOT NULL DEFAULT 100,
          \`status\` VARCHAR(20) NOT NULL DEFAULT 'active',
          \`startDate\` DATETIME DEFAULT CURRENT_TIMESTAMP,
          \`expiresAt\` DATETIME NULL,
          \`createdAt\` DATETIME DEFAULT CURRENT_TIMESTAMP,
          \`updatedAt\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX \`IX_UserSubscriptions_userId\` (\`userId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      // 5. Seed default plans if empty
      const plansCount = await pool.request().query('SELECT COUNT(*) as total FROM `SubscriptionPlans`');
      if (Number(plansCount.recordset?.[0]?.total || 0) === 0) {
        for (const plan of Object.values(SubscriptionService.DEFAULT_PLANS)) {
          await pool
            .request()
            .input('code', sql.VarChar, plan.code)
            .input('name', sql.NVarChar, plan.name)
            .input('price', sql.Decimal(12, 2), plan.price)
            .input('currency', sql.VarChar, plan.currency)
            .input('billingCycle', sql.VarChar, plan.billingCycle)
            .input('tokenQuota', sql.Int, plan.tokenQuota)
            .input('minTokenAsk', sql.Int, plan.minTokenAsk)
            .input('canProposeContent', sql.Bit, plan.canProposeContent ? 1 : 0)
            .input('description', sql.NVarChar, plan.description)
            .input('features', sql.NVarChar, JSON.stringify(plan.features))
            .query(`
              INSERT INTO \`SubscriptionPlans\` (\`code\`, \`name\`, \`price\`, \`currency\`, \`billingCycle\`, \`tokenQuota\`, \`minTokenAsk\`, \`canProposeContent\`, \`description\`, \`features\`)
              VALUES (@code, @name, @price, @currency, @billingCycle, @tokenQuota, @minTokenAsk, @canProposeContent, @description, @features)
            `);
        }
      }

      this.tablesInitialized = true;
    } catch (err: any) {
      this.logger.error(`Error ensuring subscription tables: ${err.message}`);
    }
  }

  /**
   * Get all active subscription plans from the Database
   */
  async getPlans(): Promise<PlanConfigRecord[]> {
    await this.ensureTablesExist();
    const pool = await poolPromise;
    if (!pool) {
      return Object.values(SubscriptionService.DEFAULT_PLANS);
    }

    try {
      const result = await pool.request().query(`
        SELECT * FROM \`SubscriptionPlans\` 
        WHERE \`isActive\` = 1 
        ORDER BY \`displayOrder\` ASC, \`price\` ASC
      `);

      if (result.recordset && result.recordset.length > 0) {
        return result.recordset.map((row: any) => {
          let parsedFeatures: string[] = [];
          if (row.features) {
            try {
              parsedFeatures = typeof row.features === 'string' ? JSON.parse(row.features) : row.features;
            } catch {
              parsedFeatures = [];
            }
          }
          return {
            id: row.id,
            code: row.code,
            name: row.name,
            price: Number(row.price || 0),
            currency: row.currency || 'VND',
            billingCycle: row.billingCycle || 'monthly',
            tokenQuota: Number(row.tokenQuota || 0),
            minTokenAsk: Number(row.minTokenAsk || 50),
            canProposeContent: Boolean(row.canProposeContent),
            description: row.description || '',
            features: parsedFeatures,
            isActive: Boolean(row.isActive),
            displayOrder: Number(row.displayOrder || 0),
          };
        });
      }
    } catch (err: any) {
      this.logger.warn(`Failed to fetch plans from database, using defaults: ${err.message}`);
    }

    return Object.values(SubscriptionService.DEFAULT_PLANS);
  }

  /**
   * Get specific plan configuration by code
   */
  async getPlanByCode(planCode: string): Promise<PlanConfigRecord | null> {
    const normalizedCode = (planCode || '').toLowerCase().trim();
    const plans = await this.getPlans();
    const match = plans.find((p) => p.code.toLowerCase() === normalizedCode);
    if (match) return match;

    // Backwards compatibility - Đã comment out 2 gói premium và business
    // if (normalizedCode === 'premium') return plans.find((p) => p.code === 'pro') || null;
    // if (normalizedCode === 'business') return plans.find((p) => p.code === 'max') || null;

    return SubscriptionService.DEFAULT_PLANS[normalizedCode] || null;
  }

  /**
   * Fetch user subscription and token balance
   */
  async getUserSubscription(userId: number, isAdmin = false): Promise<UserSubscriptionRecord> {
    // Admin check: unlimited token allocation and privileges
    if (isAdmin || userId === 1 || userId === 999999) {
      return {
        id: 999999,
        userId,
        plan: 'admin',
        planType: 'administrator',
        monthlyPrice: 0,
        tokenBalance: 999999999,
        totalTokensUsed: 0,
        minTokenAsk: 0,
        canProposeContent: true,
        status: 'active',
        startDate: new Date(),
        expiresAt: null,
        isAdmin: true,
        isUnlimited: true,
      };
    }

    await this.ensureTablesExist();
    const pool = await poolPromise;

    const defaultRecord: UserSubscriptionRecord = {
      id: Date.now(),
      userId,
      plan: 'free',
      planType: 'personal',
      monthlyPrice: 0,
      tokenBalance: 10000,
      totalTokensUsed: 0,
      minTokenAsk: 50,
      canProposeContent: false,
      status: 'active',
      startDate: new Date(),
      expiresAt: null,
    };

    if (!pool) return defaultRecord;

    try {
      const res = await pool
        .request()
        .input('userId', sql.Int, userId)
        .query('SELECT * FROM `UserSubscriptions` WHERE `userId` = @userId LIMIT 1');

      if (!res.recordset || res.recordset.length === 0) {
        // Auto-create initial Free subscription for new user
        await pool
          .request()
          .input('userId', sql.Int, userId)
          .input('plan', sql.VarChar, 'free')
          .input('planType', sql.VarChar, 'personal')
          .input('monthlyPrice', sql.Decimal(12, 2), 0)
          .input('tokenBalance', sql.Int, 10000)
          .input('totalTokensUsed', sql.Int, 0)
          .input('minTokenAsk', sql.Int, 50)
          .input('canProposeContent', sql.Bit, 0)
          .input('status', sql.VarChar, 'active')
          .query(`
            INSERT INTO \`UserSubscriptions\` 
              (\`userId\`, \`plan\`, \`planType\`, \`monthlyPrice\`, \`tokenBalance\`, \`totalTokensUsed\`, \`minTokenAsk\`, \`canProposeContent\`, \`status\`, \`startDate\`, \`expiresAt\`, \`createdAt\`, \`updatedAt\`)
            VALUES 
              (@userId, @plan, @planType, @monthlyPrice, @tokenBalance, @totalTokensUsed, @minTokenAsk, @canProposeContent, @status, NOW(), NULL, NOW(), NOW())
          `);

        const createdRes = await pool
          .request()
          .input('userId', sql.Int, userId)
          .query('SELECT * FROM `UserSubscriptions` WHERE `userId` = @userId LIMIT 1');

        const row = createdRes.recordset[0];
        return {
          id: row.id,
          userId: row.userId,
          plan: row.plan,
          planType: row.planType,
          monthlyPrice: Number(row.monthlyPrice || 0),
          tokenBalance: Number(row.tokenBalance || 10000),
          totalTokensUsed: Number(row.totalTokensUsed || 0),
          minTokenAsk: Number(row.minTokenAsk || 50),
          canProposeContent: Boolean(row.canProposeContent),
          status: row.status,
          startDate: row.startDate,
          expiresAt: row.expiresAt,
        };
      }

      const row = res.recordset[0];
      return {
        id: row.id,
        userId: row.userId,
        plan: row.plan,
        planType: row.planType,
        monthlyPrice: Number(row.monthlyPrice || 0),
        tokenBalance: Number(row.tokenBalance ?? 10000),
        totalTokensUsed: Number(row.totalTokensUsed || 0),
        minTokenAsk: Number(row.minTokenAsk || 50),
        canProposeContent: Boolean(row.canProposeContent || ['pro', 'max'].includes(String(row.plan).toLowerCase())),
        status: row.status,
        startDate: row.startDate,
        expiresAt: row.expiresAt,
      };
    } catch (err: any) {
      this.logger.warn(`Error fetching user subscription: ${err.message}`);
      return defaultRecord;
    }
  }

  /**
   * Subscribe/Upgrade user plan, record purchase order log in database, and dispatch confirmation email
   */
  async upgradeSubscription(
    userId: number,
    planCode: string,
  ): Promise<{ message: string; subscription: UserSubscriptionRecord; order: any }> {
    const plan = await this.getPlanByCode(planCode);
    if (!plan) {
      throw new BadRequestException(`Gói cước '${planCode}' không tồn tại. Vui lòng chọn một trong các gói: plus, pro, max.`);
    }

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu để nâng cấp gói cước.');
    }

    // 1. Fetch User details for email notification
    const userRes = await pool
      .request()
      .input('id', sql.Int, userId)
      .query('SELECT id, username, email, firstName, lastName FROM `Users` WHERE `id` = @id LIMIT 1');

    const user = userRes.recordset?.[0];
    const userEmail = user?.email || null;
    const userName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Quý khách';

    // 2. Generate unique Order Code
    const orderCode = `ORD-${Date.now()}-${userId}`;
    const tokensGranted = plan.tokenQuota;
    const startDate = new Date();
    // 30 days validity for paid plans
    const expiresAt = plan.price > 0 ? new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000) : null;

    try {
      // 3. Upsert UserSubscriptions with new plan and tokens
      await pool
        .request()
        .input('userId', sql.Int, userId)
        .input('plan', sql.VarChar, plan.code)
        .input('planType', sql.VarChar, plan.code === 'max' ? 'enterprise' : 'personal')
        .input('monthlyPrice', sql.Decimal(12, 2), plan.price)
        .input('tokensGranted', sql.Int, tokensGranted)
        .input('minTokenAsk', sql.Int, plan.minTokenAsk)
        .input('canProposeContent', sql.Bit, plan.canProposeContent ? 1 : 0)
        .input('startDate', sql.DateTime, startDate)
        .input('expiresAt', sql.DateTime, expiresAt)
        .query(`
          INSERT INTO \`UserSubscriptions\` 
            (\`userId\`, \`plan\`, \`planType\`, \`monthlyPrice\`, \`tokenBalance\`, \`totalTokensUsed\`, \`minTokenAsk\`, \`canProposeContent\`, \`status\`, \`startDate\`, \`expiresAt\`, \`createdAt\`, \`updatedAt\`)
          VALUES 
            (@userId, @plan, @planType, @monthlyPrice, @tokensGranted, 0, @minTokenAsk, @canProposeContent, 'active', @startDate, @expiresAt, NOW(), NOW())
          ON DUPLICATE KEY UPDATE
            \`plan\` = VALUES(\`plan\`),
            \`planType\` = VALUES(\`planType\`),
            \`monthlyPrice\` = VALUES(\`monthlyPrice\`),
            \`tokenBalance\` = \`tokenBalance\` + VALUES(\`tokenBalance\`),
            \`minTokenAsk\` = VALUES(\`minTokenAsk\`),
            \`canProposeContent\` = VALUES(\`canProposeContent\`),
            \`status\` = 'active',
            \`startDate\` = VALUES(\`startDate\`),
            \`expiresAt\` = VALUES(\`expiresAt\`),
            \`updatedAt\` = NOW()
        `);

      // 4. Record purchase order log in SubscriptionOrders table
      await pool
        .request()
        .input('orderCode', sql.VarChar, orderCode)
        .input('userId', sql.Int, userId)
        .input('planCode', sql.VarChar, plan.code)
        .input('planName', sql.NVarChar, plan.name)
        .input('amount', sql.Decimal(12, 2), plan.price)
        .input('tokensGranted', sql.Int, tokensGranted)
        .input('paymentStatus', sql.VarChar, 'completed')
        .input('paymentMethod', sql.VarChar, 'direct_activation')
        .input('userEmail', sql.VarChar, userEmail)
        .input('notes', sql.NVarChar, `Đăng ký kích hoạt gói ${plan.name} (+${tokensGranted.toLocaleString('vi-VN')} tokens)`)
        .query(`
          INSERT INTO \`SubscriptionOrders\` 
            (\`orderCode\`, \`userId\`, \`planCode\`, \`planName\`, \`amount\`, \`tokensGranted\`, \`paymentStatus\`, \`paymentMethod\`, \`userEmail\`, \`notes\`, \`createdAt\`)
          VALUES 
            (@orderCode, @userId, @planCode, @planName, @amount, @tokensGranted, @paymentStatus, @paymentMethod, @userEmail, @notes, NOW())
        `);

      // 5. Fetch updated subscription
      const updatedSub = await this.getUserSubscription(userId);

      // 6. Send Email notification to user's registered email
      if (userEmail) {
        MailService.getInstance()
          .sendSubscriptionEmail({
            to: userEmail,
            userName,
            planName: plan.name,
            planCode: plan.code,
            price: plan.price,
            tokensGranted,
            minTokenAsk: plan.minTokenAsk,
            canProposeContent: plan.canProposeContent,
            orderCode,
          })
          .catch((mailErr) => {
            this.logger.warn(`Failed to send subscription confirmation email: ${mailErr.message}`);
          });
      }

      return {
        message: `Đăng ký thành công ${plan.name}! Tài khoản được cộng +${tokensGranted.toLocaleString('vi-VN')} tokens. Email xác nhận đã được gửi về ${userEmail || 'email của bạn'}.`,
        subscription: updatedSub,
        order: {
          orderCode,
          plan: plan.name,
          planCode: plan.code,
          tokensGranted,
          amount: plan.price,
          status: 'completed',
          date: startDate,
        },
      };
    } catch (err: any) {
      this.logger.error(`Error in upgradeSubscription: ${err.message}`);
      throw new InternalServerErrorException(`Lỗi khi nâng cấp gói cước: ${err.message}`);
    }
  }

  /**
   * Check if user is allowed to ask a question based on token balance & minTokenAsk.
   * Admin accounts are unrestricted (unlimited).
   */
  async checkTokenAllowance(
    userId: number,
    isAdmin = false,
  ): Promise<{
    allowed: boolean;
    balance: number;
    minTokenAsk: number;
    plan: string;
    message?: string;
  }> {
    if (isAdmin || userId === 1 || userId === 999999) {
      return {
        allowed: true,
        balance: 999999999,
        minTokenAsk: 0,
        plan: 'admin',
      };
    }

    const sub = await this.getUserSubscription(userId);
    const minTokenAsk = sub.minTokenAsk || 50;

    if (sub.tokenBalance < minTokenAsk) {
      return {
        allowed: false,
        balance: sub.tokenBalance,
        minTokenAsk,
        plan: sub.plan,
        message: `Tài khoản của bạn hiện có ${sub.tokenBalance} token (cần tối thiểu ${minTokenAsk} token để gửi câu hỏi). User đã hết token, vui lòng nâng cấp thêm gói cước hoặc chờ reset limit để tiếp tục sử dụng.`,
      };
    }

    return {
      allowed: true,
      balance: sub.tokenBalance,
      minTokenAsk,
      plan: sub.plan,
    };
  }

  /**
   * Deduct tokens and log usage in TokenUsageLogs.
   * If user's balance drops to 0 or was less than consumed tokens, flags isOutOfTokens = true.
   */
  async recordTokenUsage(
    userId: number,
    data: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      sessionId?: string;
      model?: string;
      userQuestion?: string;
      isAdmin?: boolean;
    },
  ): Promise<{
    tokensUsed: number;
    tokensBefore: number;
    tokensAfter: number;
    isOutOfTokens: boolean;
  }> {
    const totalTokens = Math.max(1, data.totalTokens || (data.promptTokens + data.completionTokens) || 100);

    if (data.isAdmin || userId === 1 || userId === 999999) {
      // Log for admin auditing without debiting
      const pool = await poolPromise;
      if (pool) {
        try {
          await pool
            .request()
            .input('userId', sql.Int, userId)
            .input('sessionId', sql.VarChar, data.sessionId || null)
            .input('promptTokens', sql.Int, data.promptTokens || 0)
            .input('completionTokens', sql.Int, data.completionTokens || 0)
            .input('totalTokens', sql.Int, totalTokens)
            .input('tokensBefore', sql.Int, 999999999)
            .input('tokensAfter', sql.Int, 999999999)
            .input('model', sql.VarChar, data.model || 'Qwen/Qwen3.5-4B')
            .input('userQuestion', sql.NVarChar, (data.userQuestion || '').substring(0, 990))
            .query(`
              INSERT INTO \`TokenUsageLogs\` 
                (\`userId\`, \`sessionId\`, \`promptTokens\`, \`completionTokens\`, \`totalTokens\`, \`tokensBefore\`, \`tokensAfter\`, \`model\`, \`userQuestion\`, \`createdAt\`)
              VALUES 
                (@userId, @sessionId, @promptTokens, @completionTokens, @totalTokens, @tokensBefore, @tokensAfter, @model, @userQuestion, NOW())
            `);
        } catch { }
      }
      return {
        tokensUsed: totalTokens,
        tokensBefore: 999999999,
        tokensAfter: 999999999,
        isOutOfTokens: false,
      };
    }

    const sub = await this.getUserSubscription(userId);
    const tokensBefore = sub.tokenBalance;
    const tokensAfter = Math.max(0, tokensBefore - totalTokens);
    const minTokenAsk = sub.minTokenAsk || 50;

    // Check condition: Question was difficult and consumed more tokens than user had, or balance drops below minTokenAsk
    const isOutOfTokens = tokensBefore < totalTokens || tokensAfter < minTokenAsk;

    const pool = await poolPromise;
    if (pool) {
      try {
        await pool
          .request()
          .input('userId', sql.Int, userId)
          .input('tokensAfter', sql.Int, tokensAfter)
          .input('tokensUsed', sql.Int, totalTokens)
          .query(`
            UPDATE \`UserSubscriptions\` 
            SET \`tokenBalance\` = @tokensAfter, 
                \`totalTokensUsed\` = \`totalTokensUsed\` + @tokensUsed,
                \`updatedAt\` = NOW()
            WHERE \`userId\` = @userId
          `);

        await pool
          .request()
          .input('userId', sql.Int, userId)
          .input('sessionId', sql.VarChar, data.sessionId || null)
          .input('promptTokens', sql.Int, data.promptTokens || 0)
          .input('completionTokens', sql.Int, data.completionTokens || 0)
          .input('totalTokens', sql.Int, totalTokens)
          .input('tokensBefore', sql.Int, tokensBefore)
          .input('tokensAfter', sql.Int, tokensAfter)
          .input('model', sql.VarChar, data.model || 'Qwen/Qwen3.5-4B')
          .input('userQuestion', sql.NVarChar, (data.userQuestion || '').substring(0, 990))
          .query(`
            INSERT INTO \`TokenUsageLogs\` 
              (\`userId\`, \`sessionId\`, \`promptTokens\`, \`completionTokens\`, \`totalTokens\`, \`tokensBefore\`, \`tokensAfter\`, \`model\`, \`userQuestion\`, \`createdAt\`)
            VALUES 
              (@userId, @sessionId, @promptTokens, @completionTokens, @totalTokens, @tokensBefore, @tokensAfter, @model, @userQuestion, NOW())
          `);
      } catch (dbErr: any) {
        this.logger.warn(`Failed to persist token usage log: ${dbErr.message}`);
      }
    }

    return {
      tokensUsed: totalTokens,
      tokensBefore,
      tokensAfter,
      isOutOfTokens,
    };
  }

  /**
   * Get purchase order logs of user
   */
  async getUserOrders(userId: number): Promise<any[]> {
    await this.ensureTablesExist();
    const pool = await poolPromise;
    if (!pool) return [];

    try {
      const res = await pool
        .request()
        .input('userId', sql.Int, userId)
        .query('SELECT * FROM `SubscriptionOrders` WHERE `userId` = @userId ORDER BY `createdAt` DESC');
      return res.recordset || [];
    } catch {
      return [];
    }
  }

  /**
   * Check if user is eligible to propose news or documents (Pro, Max, or Admin)
   */
  async canUserProposeContent(userId: number, isAdmin = false): Promise<boolean> {
    if (isAdmin || userId === 1 || userId === 999999) return true;
    const sub = await this.getUserSubscription(userId);
    return Boolean(sub.canProposeContent || ['pro', 'max'].includes(sub.plan.toLowerCase()));
  }

  /**
   * Legacy query count limit check for backwards compatibility
   */
  async checkAndIncrementUsage(userId: number): Promise<{
    plan: string;
    dailyLimit: number | string;
    usedToday: number;
    remaining: number | string;
  }> {
    const sub = await this.getUserSubscription(userId);
    return {
      plan: sub.plan,
      dailyLimit: 'unlimited',
      usedToday: sub.totalTokensUsed,
      remaining: sub.tokenBalance,
    };
  }
}
