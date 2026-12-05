import {
  Injectable,
  InternalServerErrorException,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Logger,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { sql, poolPromise, IDbPool, IDbRequest, IDbTransaction } from '../../core/database/database.provider';
import { readRequiredEnv } from '../../common/utils/env.util';
import { codedHttpError } from './coded-http-error';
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
  dailyTokensUsed?: number;
  lastResetDate?: string | null;
  minTokenAsk: number;
  canProposeContent: boolean;
  status: 'active' | 'expired' | 'cancelled';
  startDate: Date;
  expiresAt: Date | null;
  upgradedFromPlan?: string | null;
  oldPlanExpiresAt?: Date | null;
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

/**
 * Thứ bậc các gói cước để kiểm soát nâng cấp / hạ cấp
 */
export const PLAN_TIERS: Record<string, number> = {
  free: 0,
  plus: 1,
  pro: 2,
  max: 3,
};

/**
 * Tính ngày kết thúc chu kỳ (mặc định 30 ngày) kết thúc chuẩn xác vào 00:00:00 UTC của ngày cuối chu kỳ
 */
export function calculateCycleEndUtc(cycleDays = 30): Date {
  const now = new Date();
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + cycleDays,
      0,
      0,
      0,
      0,
    ),
  );
}

/**
 * Lấy chuỗi ngày UTC hiện tại (định dạng 'YYYY-MM-DD')
 */
export function getUtcDateString(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Định dạng ngày UTC sang chuỗi DD/MM/YYYY
 */
export function formatUtcDate(d: Date | string | null): string {
  if (!d) return '';
  const dateObj = new Date(d);
  const day = String(dateObj.getUTCDate()).padStart(2, '0');
  const month = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const year = dateObj.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Xác nhận thanh toán từ IPN của cổng thanh toán SePay (notification_type = ORDER_PAID).
 * Giao dịch trên cổng là căn cứ duy nhất để kích hoạt đơn đã trả tiền.
 */
export interface SepayPaymentConfirmation {
  /** transaction.transaction_id: mã giao dịch riêng của lần thanh toán trên cổng SePay. */
  transactionId: string;
  /** order.order_amount do cổng báo, ví dụ "50000.00". */
  paidAmount: unknown;
  /** order.order_currency do cổng báo, ví dụ "VND". */
  currency: unknown;
}

/** Kết quả trừ token cho một câu trả lời AI (xem SubscriptionService.recordTokenUsage). */
export interface TokenUsageCharge {
  /** Số token mô hình báo đã dùng cho câu trả lời. */
  tokensUsed: number;
  /** Số token thực trừ khỏi số dư (nhỏ hơn tokensUsed khi số dư không đủ). */
  tokensCharged: number;
  tokensBefore: number;
  tokensAfter: number;
  isOutOfTokens: boolean;
  plan: string;
  minTokenAsk: number;
}

/** Số dư hiển thị cho quản trị viên (không bị trừ token); cũng là giá trị ghi vào TokenUsageLogs. */
const ADMIN_TOKEN_BALANCE = 999999999;

/** Độ dài tối đa của SubscriptionOrders.sepayTransactionId (VARCHAR(100)). */
const SEPAY_TRANSACTION_ID_MAX_LENGTH = 100;

/** Định nghĩa cột mã giao dịch SePay; trùng với database/migrations/2026_add_sepay_transaction_id.sql. */
const SEPAY_TRANSACTION_ID_COLUMN = 'VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL';
const SEPAY_TRANSACTION_ID_INDEX = 'UX_SubscriptionOrders_sepayTransactionId';

/** Lỗi MySQL vi phạm khóa UNIQUE (ER_DUP_ENTRY). */
function isDuplicateKeyError(err: any): boolean {
  return err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062;
}

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);
  private tablesInitialized = false;

  /**
   * Tạo mã đơn hàng chuẩn SePay: SEPAY_ORDER_PREFIX + 6 số timestamp + 8 số date (YYYYMMDD).
   * SEPAY_ORDER_PREFIX là bắt buộc (phải trùng tiền tố cấu hình trên SePay); thiếu thì báo lỗi.
   */
  public generateOrderCode(): string {
    const orderPrefix = readRequiredEnv(['SEPAY_ORDER_PREFIX'] as const, 'Mã đơn hàng SePay').SEPAY_ORDER_PREFIX;
    if (!/^[A-Za-z0-9]+$/.test(orderPrefix)) {
      throw new ServiceUnavailableException('SEPAY_ORDER_PREFIX chỉ được chứa chữ cái và chữ số.');
    }
    const dateStr = getUtcDateString().replace(/-/g, ''); // 8 số date (YYYYMMDD)
    const timeStr = Date.now().toString().slice(-6); // 6 số timestamp
    return `${orderPrefix}${timeStr}${dateStr}`;
  }

  /**
   * Dữ liệu seed cho bảng SubscriptionPlans khi bảng còn trống. Không dùng để thay thế
   * dữ liệu trong database khi truy vấn lỗi hoặc không tìm thấy gói.
   */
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
      description: 'Trải nghiệm trợ lý pháp luật AI với 10.000 tokens mỗi ngày (reset lúc 00:00:00 UTC)',
      features: [
        '10.000 Token AI mỗi ngày (reset lúc 00:00:00 UTC)',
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
      description: 'Dành cho cá nhân với 100.000 tokens mỗi ngày (reset lúc 00:00:00 UTC)',
      features: [
        '100.000 Token AI mỗi ngày (reset lúc 00:00:00 UTC)',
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
      description: 'Dành cho chuyên viên pháp lý với 500.000 tokens mỗi ngày (reset lúc 00:00:00 UTC)',
      features: [
        '500.000 Token AI mỗi ngày (reset lúc 00:00:00 UTC)',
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
      description: 'Dành cho doanh nghiệp lâm nghiệp với 2.000.000 tokens mỗi ngày (reset lúc 00:00:00 UTC)',
      features: [
        '2.000.000 Token AI mỗi ngày (reset lúc 00:00:00 UTC)',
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

  private async getPool(): Promise<IDbPool> {
    const pool = await poolPromise;
    if (!pool) {
      throw new ServiceUnavailableException('Không kết nối được cơ sở dữ liệu MySQL. Vui lòng thử lại sau.');
    }
    return pool;
  }

  async ensureTablesExist(): Promise<void> {
    if (this.tablesInitialized) return;
    const pool = await this.getPool();
    try {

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
          \`sepayTransactionId\` ${SEPAY_TRANSACTION_ID_COLUMN},
          \`userEmail\` VARCHAR(255) NULL,
          \`notes\` TEXT NULL,
          \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          INDEX \`IX_SubscriptionOrders_userId\` (\`userId\`),
          INDEX \`IX_SubscriptionOrders_orderCode\` (\`orderCode\`),
          UNIQUE INDEX \`${SEPAY_TRANSACTION_ID_INDEX}\` (\`sepayTransactionId\`)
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
          \`dailyTokensUsed\` INT NOT NULL DEFAULT 0,
          \`lastResetDate\` VARCHAR(10) NULL,
          \`totalTokensUsed\` INT NOT NULL DEFAULT 0,
          \`minTokenAsk\` INT NOT NULL DEFAULT 50,
          \`canProposeContent\` BOOLEAN NOT NULL DEFAULT FALSE,
          \`dailyQueryLimit\` INT NOT NULL DEFAULT 100,
          \`status\` VARCHAR(20) NOT NULL DEFAULT 'active',
          \`startDate\` DATETIME DEFAULT CURRENT_TIMESTAMP,
          \`expiresAt\` DATETIME NULL,
          \`upgradedFromPlan\` VARCHAR(50) NULL,
          \`oldPlanExpiresAt\` DATETIME NULL,
          \`createdAt\` DATETIME DEFAULT CURRENT_TIMESTAMP,
          \`updatedAt\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX \`IX_UserSubscriptions_userId\` (\`userId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      // Bổ sung cột còn thiếu khi bảng được tạo từ schema cũ (kiểm tra từng cột, lỗi thì báo lỗi).
      const extraColumns: Array<[string, string, string]> = [
        ['UserSubscriptions', 'lastResetDate', 'VARCHAR(10) NULL'],
        ['UserSubscriptions', 'dailyTokensUsed', 'INT NOT NULL DEFAULT 0'],
        ['UserSubscriptions', 'upgradedFromPlan', 'VARCHAR(50) NULL'],
        ['UserSubscriptions', 'oldPlanExpiresAt', 'DATETIME NULL'],
        // Giống migration 2026_add_sepay_transaction_id.sql.
        ['SubscriptionOrders', 'sepayTransactionId', SEPAY_TRANSACTION_ID_COLUMN],
      ];
      for (const [tableName, columnName, definition] of extraColumns) {
        const exists = await pool
          .request()
          .input('tableName', sql.VarChar, tableName)
          .input('columnName', sql.VarChar, columnName)
          .query(`
            SELECT COUNT(*) AS total FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = @tableName AND COLUMN_NAME = @columnName
          `);
        if (Number(exists.recordset?.[0]?.total || 0) === 0) {
          // Tên bảng, cột và definition lấy từ danh sách cố định ở trên, không từ dữ liệu người dùng.
          await pool.request().query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`);
        }
      }

      // Mỗi giao dịch SePay chỉ gắn với một đơn: khóa UNIQUE trên sepayTransactionId (NULL không tính trùng).
      const sepayIndex = await pool
        .request()
        .input('indexName', sql.VarChar, SEPAY_TRANSACTION_ID_INDEX)
        .query(`
          SELECT COUNT(*) AS total FROM information_schema.STATISTICS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'SubscriptionOrders' AND INDEX_NAME = @indexName
        `);
      if (Number(sepayIndex.recordset?.[0]?.total || 0) === 0) {
        await pool
          .request()
          .query(`ALTER TABLE \`SubscriptionOrders\` ADD UNIQUE INDEX \`${SEPAY_TRANSACTION_ID_INDEX}\` (\`sepayTransactionId\`)`);
      }

      // 5. Seed các gói mặc định khi bảng còn trống. Không bao giờ ghi đè gói đã có: giá, hạn mức
      //    quản trị viên đã sửa được giữ nguyên (ON DUPLICATE KEY UPDATE không đổi cột nào, chỉ để hai
      //    tiến trình khởi động cùng lúc không làm nhau lỗi khóa trùng).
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
              ON DUPLICATE KEY UPDATE \`code\` = \`code\`
            `);
        }
      }

      this.tablesInitialized = true;
    } catch (err: any) {
      this.logger.error(`Error ensuring subscription tables: ${err.message}`);
      throw codedHttpError(
        InternalServerErrorException,
        'SUBSCRIPTION_TABLES_INIT_FAILED',
        'Không khởi tạo được các bảng gói cước trong cơ sở dữ liệu.',
      );
    }
  }

  private mapPlanRow(row: any): PlanConfigRecord {
    let parsedFeatures: string[] = [];
    if (row.features) {
      try {
        parsedFeatures = typeof row.features === 'string' ? JSON.parse(row.features) : row.features;
      } catch {
        throw new InternalServerErrorException(`Cột features của gói '${row.code}' không phải JSON hợp lệ.`);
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
  }

  /**
   * Danh sách gói đang mở bán, đọc từ bảng SubscriptionPlans. Lỗi database thì báo lỗi.
   */
  async getPlans(): Promise<PlanConfigRecord[]> {
    await this.ensureTablesExist();
    const pool = await this.getPool();
    const result = await pool.request().query(`
      SELECT * FROM \`SubscriptionPlans\`
      WHERE \`isActive\` = 1
      ORDER BY \`displayOrder\` ASC, \`price\` ASC
    `);
    return (result.recordset || []).map((row: any) => this.mapPlanRow(row));
  }

  /**
   * Cấu hình một gói theo mã, đọc từ bảng SubscriptionPlans.
   * - Mặc định chỉ trả gói đang mở bán (dùng khi mua hoặc kích hoạt gói mới).
   * - includeInactive: true để đọc cả gói đã ngừng bán (gói hiện tại của người dùng, đơn đã trả tiền).
   * Không có gói thì trả null; không thay bằng cấu hình viết cứng trong mã.
   */
  async getPlanByCode(planCode: string, options: { includeInactive?: boolean } = {}): Promise<PlanConfigRecord | null> {
    const normalizedCode = (planCode || '').toLowerCase().trim();
    if (!normalizedCode) return null;
    await this.ensureTablesExist();
    const pool = await this.getPool();
    const result = await pool
      .request()
      .input('code', sql.VarChar, normalizedCode)
      .query(
        options.includeInactive
          ? 'SELECT * FROM `SubscriptionPlans` WHERE `code` = @code LIMIT 1'
          : 'SELECT * FROM `SubscriptionPlans` WHERE `code` = @code AND `isActive` = 1 LIMIT 1',
      );
    const row = result.recordset?.[0];
    return row ? this.mapPlanRow(row) : null;
  }

  /**
   * Chặn 1 user đăng ký nhiều gói trong 1 tháng.
   * - Không được mua trùng gói hiện tại khi gói vẫn còn chu kỳ hiệu lực.
   * - Không được hạ cấp gói khi gói hiện tại vẫn còn chu kỳ hiệu lực.
   * - Chỉ cho phép NÂNG CẤP lên gói cao hơn (free -> plus/pro/max, plus -> pro/max, pro -> max).
   * - Gói Max là gói cao cấp nhất, không thể nâng cấp thêm trong chu kỳ.
   */
  validateSubscriptionRequest(
    currentSub: UserSubscriptionRecord,
    targetPlanCode: string,
  ): { isUpgrade: boolean; message?: string } {
    const currentPlan = (currentSub.plan || 'free').toLowerCase();
    const targetPlan = (targetPlanCode || '').toLowerCase().trim();

    if (currentSub.isAdmin) {
      return { isUpgrade: false };
    }

    const now = new Date();
    const hasActiveCycle =
      currentPlan !== 'free' &&
      currentSub.expiresAt &&
      now < new Date(currentSub.expiresAt);

    if (!hasActiveCycle) {
      // Đang dùng Free (getUserSubscription đã đưa gói hết hạn chu kỳ về Free). Kích hoạt lại đúng gói
      // đang dùng bị từ chối: nếu không, mỗi lần gọi lại đặt tokenBalance về hạn mức ngày, tức là tự nạp
      // token không giới hạn qua gói Free.
      if (targetPlan === currentPlan) {
        throw codedHttpError(
          ConflictException,
          'SUBSCRIPTION_ALREADY_ACTIVE',
          `Bạn đang sử dụng gói ${currentPlan.toUpperCase()}. Kích hoạt lại không cấp thêm token; số dư được đặt lại lúc 00:00:00 UTC mỗi ngày.`,
        );
      }
      return { isUpgrade: targetPlan !== 'free' };
    }

    const currentTier = PLAN_TIERS[currentPlan] ?? 0;
    const targetTier = PLAN_TIERS[targetPlan] ?? 0;
    const expiryStr = formatUtcDate(currentSub.expiresAt);

    if (currentTier === 3) {
      // Đang ở gói MAX (cấp cao nhất)
      throw new BadRequestException(
        `Bạn đang sử dụng gói MAX - gói cước cao cấp nhất với đầy đủ quyền lợi tối đa trong chu kỳ hiện tại (kết thúc lúc 00:00:00 UTC ngày ${expiryStr}). Bạn không thể đăng ký thêm gói cước trong chu kỳ tháng này.`,
      );
    }

    if (targetTier === currentTier) {
      throw new BadRequestException(
        `Bạn đang sử dụng gói ${currentPlan.toUpperCase()} có hiệu lực đến 00:00:00 UTC ngày ${expiryStr}. Mỗi người dùng chỉ được đăng ký 1 gói trong chu kỳ 1 tháng. Bạn chỉ có thể nâng cấp lên gói cao hơn hoặc chờ hết chu kỳ để gia hạn.`,
      );
    }

    if (targetTier < currentTier) {
      throw new BadRequestException(
        `Bạn đang sử dụng gói ${currentPlan.toUpperCase()} (cấp cao hơn) có hiệu lực đến 00:00:00 UTC ngày ${expiryStr}. Không thể hạ cấp gói cước khi chu kỳ hiện tại vẫn còn hiệu lực.`,
      );
    }

    // targetTier > currentTier -> NÂNG CẤP HỢP LỆ
    return { isUpgrade: true };
  }

  /**
   * Tạo thông báo hết token khi chặn câu hỏi trước khi gọi AI.
   * Gói cấp thấp: đề xuất nâng cấp gói cao hơn hoặc chờ 00:00:00 UTC.
   * Gói Max: chỉ thông báo hết token ngày và mời quay lại vào ngày mai (00:00:00 UTC), KHÔNG đề xuất nâng cấp.
   */
  buildOutOfTokensMessage(planCode: string, balance: number, minTokenAsk: number): string {
    const plan = (planCode || 'free').toLowerCase();
    if (plan === 'max') {
      return `User đã hết token trong ngày. Hạn mức token của gói Max sẽ được tự động reset vào 00:00:00 UTC ngày mai. Vui lòng quay lại sau. (Tài khoản hiện có ${balance.toLocaleString('vi-VN')} token, cần tối thiểu ${minTokenAsk} token để đặt câu hỏi).`;
    }
    if (plan === 'pro') {
      return `User đã hết token trong ngày của gói Pro. Vui lòng nâng cấp lên gói Max để nhận hạn mức 2.000.000 token/ngày hoặc chờ hệ thống reset limit vào 00:00:00 UTC ngày mai. (Tài khoản hiện có ${balance.toLocaleString('vi-VN')} token, cần tối thiểu ${minTokenAsk} token để đặt câu hỏi).`;
    }
    if (plan === 'plus') {
      return `User đã hết token trong ngày của gói Plus. Vui lòng nâng cấp lên gói Pro hoặc Max để nhận thêm token mỗi ngày hoặc chờ hệ thống reset limit vào 00:00:00 UTC ngày mai. (Tài khoản hiện có ${balance.toLocaleString('vi-VN')} token, cần tối thiểu ${minTokenAsk} token để đặt câu hỏi).`;
    }
    return `User đã hết token trong ngày. Vui lòng nâng cấp lên gói Plus, Pro hoặc Max để nhận thêm token mỗi ngày hoặc chờ hệ thống reset limit vào 00:00:00 UTC ngày mai. (Tài khoản hiện có ${balance.toLocaleString('vi-VN')} token, cần tối thiểu ${minTokenAsk} token để đặt câu hỏi).`;
  }

  /**
   * Tạo thông báo đính kèm vào câu trả lời AI khi câu hỏi tiêu tốn hết token còn lại.
   * Gói cấp thấp: đề xuất nâng cấp gói cao hơn.
   * Gói Max: chỉ thông báo hết token ngày và chờ 00:00:00 UTC ngày mai.
   */
  buildAppendedOutOfTokensNotice(planCode: string, tokensUsed: number, tokensAfter: number, minTokenAsk: number): string {
    const plan = (planCode || 'free').toLowerCase();
    if (plan === 'max') {
      return `\n\n---\n> ⚠️ **Thông báo:** User đã hết token trong ngày của gói Max (Câu hỏi này đã tiêu tốn **${tokensUsed.toLocaleString('vi-VN')}** token; số dư tài khoản hiện tại còn **${tokensAfter.toLocaleString('vi-VN')}** token, không đủ mức tối thiểu **${minTokenAsk}** token để tiếp tục hỏi). Hạn mức token sẽ được tự động reset vào 00:00:00 UTC ngày mai.`;
    }
    if (plan === 'pro') {
      return `\n\n---\n> ⚠️ **Thông báo:** User đã hết token trong ngày của gói Pro (Câu hỏi này đã tiêu tốn **${tokensUsed.toLocaleString('vi-VN')}** token; số dư còn **${tokensAfter.toLocaleString('vi-VN')}** token). Vui lòng nâng cấp lên gói Max để nhận 2.000.000 token mỗi ngày hoặc chờ hệ thống reset limit vào 00:00:00 UTC.`;
    }
    if (plan === 'plus') {
      return `\n\n---\n> ⚠️ **Thông báo:** User đã hết token trong ngày của gói Plus (Câu hỏi này đã tiêu tốn **${tokensUsed.toLocaleString('vi-VN')}** token; số dư còn **${tokensAfter.toLocaleString('vi-VN')}** token). Vui lòng nâng cấp lên gói Pro hoặc Max để nhận thêm token mỗi ngày hoặc chờ hệ thống reset limit vào 00:00:00 UTC.`;
    }
    return `\n\n---\n> ⚠️ **Thông báo:** User đã hết token trong ngày (Câu hỏi này đã tiêu tốn **${tokensUsed.toLocaleString('vi-VN')}** token; số dư còn **${tokensAfter.toLocaleString('vi-VN')}** token). Vui lòng nâng cấp lên gói Plus, Pro hoặc Max để tiếp tục sử dụng hoặc chờ hệ thống reset limit vào 00:00:00 UTC.`;
  }

  /**
   * Fetch user subscription and token balance
   * Tự động kiểm tra reset token ngày vào 00:00:00 UTC và kết thúc chu kỳ vào 00:00:00 UTC
   */
  async getUserSubscription(userId: number, isAdmin = false): Promise<UserSubscriptionRecord> {
    // Admin check: unlimited token allocation and privileges (isAdmin do bên gọi xác định bằng isAdminUser)
    if (isAdmin) {
      return {
        id: 999999,
        userId,
        plan: 'admin',
        planType: 'administrator',
        monthlyPrice: 0,
        tokenBalance: ADMIN_TOKEN_BALANCE,
        totalTokensUsed: 0,
        dailyTokensUsed: 0,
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
    const pool = await this.getPool();

    const todayUtc = getUtcDateString();

    // Lỗi database thì báo lỗi; không trả bản ghi gói free dựng sẵn thay cho dữ liệu thật.
    try {
      const res = await pool
        .request()
        .input('userId', sql.Int, userId)
        .query('SELECT * FROM `UserSubscriptions` WHERE `userId` = @userId LIMIT 1');

      if (!res.recordset || res.recordset.length === 0) {
        // Auto-create initial Free subscription for new user (using INSERT IGNORE to prevent ER_DUP_ENTRY race conditions)
        await pool
          .request()
          .input('userId', sql.Int, userId)
          .input('plan', sql.VarChar, 'free')
          .input('planType', sql.VarChar, 'personal')
          .input('monthlyPrice', sql.Decimal(12, 2), 0)
          .input('tokenBalance', sql.Int, 10000)
          .input('dailyTokensUsed', sql.Int, 0)
          .input('lastResetDate', sql.VarChar, todayUtc)
          .input('totalTokensUsed', sql.Int, 0)
          .input('minTokenAsk', sql.Int, 50)
          .input('canProposeContent', sql.Bit, 0)
          .input('status', sql.VarChar, 'active')
          .query(`
            INSERT IGNORE INTO \`UserSubscriptions\` 
              (\`userId\`, \`plan\`, \`planType\`, \`monthlyPrice\`, \`tokenBalance\`, \`dailyTokensUsed\`, \`lastResetDate\`, \`totalTokensUsed\`, \`minTokenAsk\`, \`canProposeContent\`, \`status\`, \`startDate\`, \`expiresAt\`, \`createdAt\`, \`updatedAt\`)
            VALUES 
              (@userId, @plan, @planType, @monthlyPrice, @tokenBalance, @dailyTokensUsed, @lastResetDate, @totalTokensUsed, @minTokenAsk, @canProposeContent, @status, NOW(), NULL, NOW(), NOW())
          `);

        const createdRes = await pool
          .request()
          .input('userId', sql.Int, userId)
          .query('SELECT * FROM `UserSubscriptions` WHERE `userId` = @userId LIMIT 1');

        const row = createdRes.recordset?.[0];
        if (!row) {
          throw new Error(`INSERT IGNORE UserSubscriptions cho userId ${userId} không tạo được bản ghi`);
        }
        return {
          id: row.id,
          userId: row.userId,
          plan: row.plan,
          planType: row.planType,
          monthlyPrice: Number(row.monthlyPrice || 0),
          tokenBalance: Number(row.tokenBalance || 10000),
          totalTokensUsed: Number(row.totalTokensUsed || 0),
          dailyTokensUsed: Number(row.dailyTokensUsed || 0),
          lastResetDate: row.lastResetDate || todayUtc,
          minTokenAsk: Number(row.minTokenAsk || 50),
          canProposeContent: Boolean(row.canProposeContent),
          status: row.status,
          startDate: row.startDate,
          expiresAt: row.expiresAt,
        };
      }

      const row = res.recordset[0];
      const now = new Date();
      let activePlanCode = (row.plan || 'free').toLowerCase();
      let expiresAt: Date | null = row.expiresAt ? new Date(row.expiresAt) : null;
      let upgradedFromPlan = row.upgradedFromPlan;
      let oldPlanExpiresAt: Date | null = row.oldPlanExpiresAt ? new Date(row.oldPlanExpiresAt) : null;

      // 1. Kiểm tra hết hạn chu kỳ vào 00:00:00 UTC
      if (activePlanCode !== 'free' && expiresAt && now >= expiresAt) {
        // Chu kỳ gói mới đã hết: kiểm tra xem gói cũ được bảo lưu còn hạn chu kỳ không
        if (upgradedFromPlan && oldPlanExpiresAt && now < oldPlanExpiresAt) {
          activePlanCode = upgradedFromPlan;
          expiresAt = oldPlanExpiresAt;
          upgradedFromPlan = null;
          oldPlanExpiresAt = null;
        } else {
          // Hết hạn chu kỳ hoàn toàn -> trở về Free
          activePlanCode = 'free';
          expiresAt = null;
          upgradedFromPlan = null;
          oldPlanExpiresAt = null;
        }
      }

      // Lấy cấu hình của gói active
      // Đọc cả gói đã ngừng bán: người đang dùng gói đó vẫn giữ quyền lợi tới hết chu kỳ.
      const planConfig = await this.getPlanByCode(activePlanCode, { includeInactive: true });
      if (!planConfig) {
        throw new Error(`Gói '${activePlanCode}' của userId ${userId} không có trong bảng SubscriptionPlans`);
      }

      const dailyQuota = Number(planConfig.tokenQuota || 10000);
      const minTokenAsk = Number(planConfig.minTokenAsk || 50);
      const canPropose = Boolean(planConfig.canProposeContent || ['pro', 'max'].includes(activePlanCode));

      // 2. Cơ chế Reset Token mỗi ngày vào 00:00:00 UTC (không cộng dồn vượt quota)
      let currentTokenBalance = Number(row.tokenBalance ?? dailyQuota);
      let dailyTokensUsed = Number(row.dailyTokensUsed || 0);
      const lastResetDate = row.lastResetDate;

      // Nếu đã sang ngày UTC mới (00:00:00 UTC) hoặc vừa thay đổi trạng thái gói
      if (lastResetDate !== todayUtc || activePlanCode !== (row.plan || '').toLowerCase()) {
        currentTokenBalance = dailyQuota;
        dailyTokensUsed = 0;

        await pool
          .request()
          .input('userId', sql.Int, userId)
          .input('plan', sql.VarChar, activePlanCode)
          .input('planType', sql.VarChar, activePlanCode === 'max' ? 'enterprise' : 'personal')
          .input('monthlyPrice', sql.Decimal(12, 2), planConfig.price)
          .input('tokenBalance', sql.Int, currentTokenBalance)
          .input('dailyTokensUsed', sql.Int, 0)
          .input('lastResetDate', sql.VarChar, todayUtc)
          .input('minTokenAsk', sql.Int, minTokenAsk)
          .input('canProposeContent', sql.Bit, canPropose ? 1 : 0)
          .input('expiresAt', expiresAt ? sql.DateTime : sql.DateTime, expiresAt)
          .input('upgradedFromPlan', sql.VarChar, upgradedFromPlan || null)
          .input('oldPlanExpiresAt', oldPlanExpiresAt ? sql.DateTime : sql.DateTime, oldPlanExpiresAt)
          .query(`
            UPDATE \`UserSubscriptions\`
            SET \`plan\` = @plan,
                \`planType\` = @planType,
                \`monthlyPrice\` = @monthlyPrice,
                \`tokenBalance\` = @tokenBalance,
                \`dailyTokensUsed\` = @dailyTokensUsed,
                \`lastResetDate\` = @lastResetDate,
                \`minTokenAsk\` = @minTokenAsk,
                \`canProposeContent\` = @canProposeContent,
                \`expiresAt\` = @expiresAt,
                \`upgradedFromPlan\` = @upgradedFromPlan,
                \`oldPlanExpiresAt\` = @oldPlanExpiresAt,
                \`updatedAt\` = NOW()
            WHERE \`userId\` = @userId
          `);
      }

      return {
        id: row.id,
        userId: row.userId,
        plan: activePlanCode,
        planType: row.planType,
        monthlyPrice: Number(row.monthlyPrice || planConfig.price || 0),
        tokenBalance: currentTokenBalance,
        totalTokensUsed: Number(row.totalTokensUsed || 0),
        dailyTokensUsed,
        lastResetDate: todayUtc,
        minTokenAsk,
        canProposeContent: canPropose,
        status: row.status || 'active',
        startDate: row.startDate,
        expiresAt,
        upgradedFromPlan,
        oldPlanExpiresAt,
      };
    } catch (err: any) {
      if (err instanceof HttpException) throw err;
      this.logger.error(`Error fetching user subscription (userId ${userId}): ${err.message}`);
      throw new InternalServerErrorException('Không đọc được thông tin gói cước của tài khoản. Vui lòng thử lại sau.');
    }
  }

  /**
   * Đăng ký hoặc Nâng cấp gói cước:
   * - Chặn đăng ký trùng hoặc hạ cấp gói trong chu kỳ tháng.
   * - Cho phép nâng cấp lên gói cao hơn: ưu đãi gói cũ vẫn được bảo lưu đến hết chu kỳ, ưu đãi gói mới tính từ thời điểm đăng ký.
   * - Hạn chu kỳ kết thúc chính xác vào 00:00:00 UTC của ngày cuối chu kỳ bất kể thời gian đăng ký.
   * - Nếu giá = 0: kích hoạt trực tiếp không cần thanh toán.
   * - Nếu giá > 0: chỉ quản trị viên được kích hoạt trực tiếp (đơn ghi 'admin_activation', số tiền 0
   *   để doanh thu khớp tiền thật). Mọi người dùng khác phải thanh toán qua POST /api/payment/checkout;
   *   gói chỉ được kích hoạt khi webhook SePay xác nhận đơn đã trả tiền (completePaidOrder).
   */
  async upgradeSubscription(
    userId: number,
    planCode: string,
    isAdmin = false,
  ): Promise<{ message: string; subscription: UserSubscriptionRecord; order: any }> {
    const plan = await this.getPlanByCode(planCode);
    if (!plan) {
      throw new BadRequestException(`Gói cước '${planCode}' không tồn tại. Vui lòng chọn một trong các gói: plus, pro, max.`);
    }

    const isPaidPlan = Number(plan.price) > 0;
    if (isPaidPlan && !isAdmin) {
      throw new HttpException(
        {
          statusCode: HttpStatus.PAYMENT_REQUIRED,
          error: 'Payment Required',
          code: 'PAYMENT_REQUIRED',
          message: `Gói ${plan.name} là gói trả phí. Vui lòng thanh toán qua cổng SePay (POST /api/payment/checkout); gói được kích hoạt sau khi giao dịch được xác nhận.`,
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    const paymentMethod = isPaidPlan ? 'admin_activation' : 'free_activation';
    const recordedAmount = isPaidPlan ? 0 : Number(plan.price);

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu để nâng cấp gói cước.');
    }

    // 1. Kiểm tra chính sách chặn nhiều gói / Nâng cấp gói
    const currentSub = await this.getUserSubscription(userId);
    const { isUpgrade } = this.validateSubscriptionRequest(currentSub, planCode);

    // 2. Fetch User details for email notification
    const userRes = await pool
      .request()
      .input('id', sql.Int, userId)
      .query('SELECT id, username, email, firstName, lastName FROM `Users` WHERE `id` = @id LIMIT 1');

    const user = userRes.recordset?.[0];
    const userEmail = user?.email || null;
    const userName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Quý khách';

    // 3. Tính toán chu kỳ kết thúc chính xác vào 00:00:00 UTC của ngày cuối chu kỳ
    const newExpiresAt = plan.price > 0 ? calculateCycleEndUtc(30) : null;
    const todayUtc = getUtcDateString();

    // 4. Xử lý bảo lưu ưu đãi gói cũ nếu nâng cấp
    let upgradedFromPlan: string | null = null;
    let oldPlanExpiresAt: Date | null = null;
    let newDailyBalance = plan.tokenQuota;

    if (isUpgrade && currentSub.plan !== 'free' && currentSub.expiresAt) {
      upgradedFromPlan = currentSub.plan;
      oldPlanExpiresAt = currentSub.expiresAt;
      // Ưu đãi gói mới được tính từ thời điểm đăng ký:
      const usedToday = currentSub.dailyTokensUsed || 0;
      newDailyBalance = Math.max(currentSub.tokenBalance, plan.tokenQuota - usedToday);
    }

    const orderCode = this.generateOrderCode();
    const canPropose = Boolean(plan.canProposeContent || ['pro', 'max'].includes(plan.code));

    try {
      // 5. Upsert UserSubscriptions with new plan and tokens
      await pool
        .request()
        .input('userId', sql.Int, userId)
        .input('plan', sql.VarChar, plan.code)
        .input('planType', sql.VarChar, plan.code === 'max' ? 'enterprise' : 'personal')
        .input('monthlyPrice', sql.Decimal(12, 2), plan.price)
        .input('tokenBalance', sql.Int, newDailyBalance)
        .input('lastResetDate', sql.VarChar, todayUtc)
        .input('dailyTokensUsed', sql.Int, currentSub.dailyTokensUsed || 0)
        .input('minTokenAsk', sql.Int, plan.minTokenAsk)
        .input('canProposeContent', sql.Bit, canPropose ? 1 : 0)
        .input('expiresAt', newExpiresAt ? sql.DateTime : sql.DateTime, newExpiresAt)
        .input('upgradedFromPlan', sql.VarChar, upgradedFromPlan)
        .input('oldPlanExpiresAt', oldPlanExpiresAt ? sql.DateTime : sql.DateTime, oldPlanExpiresAt)
        .query(`
          INSERT INTO \`UserSubscriptions\` 
            (\`userId\`, \`plan\`, \`planType\`, \`monthlyPrice\`, \`tokenBalance\`, \`dailyTokensUsed\`, \`lastResetDate\`, \`totalTokensUsed\`, \`minTokenAsk\`, \`canProposeContent\`, \`status\`, \`startDate\`, \`expiresAt\`, \`upgradedFromPlan\`, \`oldPlanExpiresAt\`, \`createdAt\`, \`updatedAt\`)
          VALUES 
            (@userId, @plan, @planType, @monthlyPrice, @tokenBalance, @dailyTokensUsed, @lastResetDate, 0, @minTokenAsk, @canProposeContent, 'active', NOW(), @expiresAt, @upgradedFromPlan, @oldPlanExpiresAt, NOW(), NOW())
          ON DUPLICATE KEY UPDATE
            \`plan\` = VALUES(\`plan\`),
            \`planType\` = VALUES(\`planType\`),
            \`monthlyPrice\` = VALUES(\`monthlyPrice\`),
            \`tokenBalance\` = VALUES(\`tokenBalance\`),
            \`lastResetDate\` = VALUES(\`lastResetDate\`),
            \`minTokenAsk\` = VALUES(\`minTokenAsk\`),
            \`canProposeContent\` = VALUES(\`canProposeContent\`),
            \`status\` = 'active',
            \`startDate\` = NOW(),
            \`expiresAt\` = VALUES(\`expiresAt\`),
            \`upgradedFromPlan\` = IF(VALUES(\`upgradedFromPlan\`) IS NOT NULL, VALUES(\`upgradedFromPlan\`), \`upgradedFromPlan\`),
            \`oldPlanExpiresAt\` = IF(VALUES(\`oldPlanExpiresAt\`) IS NOT NULL, VALUES(\`oldPlanExpiresAt\`), \`oldPlanExpiresAt\`),
            \`updatedAt\` = NOW()
        `);

      // 6. Record purchase order log in SubscriptionOrders table
      const baseNotes = isUpgrade
        ? `Nâng cấp từ gói ${currentSub.plan.toUpperCase()} lên gói ${plan.name} (Hạn mức: ${plan.tokenQuota.toLocaleString('vi-VN')} token/ngày, chu kỳ kết thúc 00:00:00 UTC ngày ${formatUtcDate(newExpiresAt)})`
        : `Đăng ký gói ${plan.name} (Hạn mức: ${plan.tokenQuota.toLocaleString('vi-VN')} token/ngày, chu kỳ kết thúc 00:00:00 UTC ngày ${formatUtcDate(newExpiresAt)})`;
      const orderNotes =
        paymentMethod === 'admin_activation'
          ? `${baseNotes} - Quản trị viên kích hoạt, không qua thanh toán (giá gói ${Number(plan.price).toLocaleString('vi-VN')} VND không tính vào doanh thu)`
          : baseNotes;

      await pool
        .request()
        .input('orderCode', sql.VarChar, orderCode)
        .input('userId', sql.Int, userId)
        .input('planCode', sql.VarChar, plan.code)
        .input('planName', sql.NVarChar, plan.name)
        .input('amount', sql.Decimal(12, 2), recordedAmount)
        .input('tokensGranted', sql.Int, plan.tokenQuota)
        .input('paymentStatus', sql.VarChar, 'completed')
        .input('paymentMethod', sql.VarChar, paymentMethod)
        .input('userEmail', sql.VarChar, userEmail)
        .input('notes', sql.NVarChar, orderNotes)
        .query(`
          INSERT INTO \`SubscriptionOrders\` 
            (\`orderCode\`, \`userId\`, \`planCode\`, \`planName\`, \`amount\`, \`tokensGranted\`, \`paymentStatus\`, \`paymentMethod\`, \`userEmail\`, \`notes\`, \`createdAt\`)
          VALUES 
            (@orderCode, @userId, @planCode, @planName, @amount, @tokensGranted, @paymentStatus, @paymentMethod, @userEmail, @notes, NOW())
        `);

      // 7. Fetch updated subscription
      const updatedSub = await this.getUserSubscription(userId);

      // 8. Send Email notification to user's registered email
      if (userEmail) {
        MailService.getInstance()
          .sendSubscriptionEmail({
            to: userEmail,
            userName,
            planName: plan.name,
            planCode: plan.code,
            price: recordedAmount,
            tokensGranted: plan.tokenQuota,
            minTokenAsk: plan.minTokenAsk,
            canProposeContent: canPropose,
            orderCode,
          })
          .catch((mailErr) => {
            this.logger.warn(`Failed to send subscription confirmation email: ${mailErr.message}`);
          });
      }

      return {
        message: `${isUpgrade ? 'Nâng cấp' : 'Đăng ký'} thành công gói ${plan.name}! Bạn nhận được ${plan.tokenQuota.toLocaleString('vi-VN')} tokens mỗi ngày (reset lúc 00:00:00 UTC). Chu kỳ kết thúc lúc 00:00:00 UTC ngày ${formatUtcDate(newExpiresAt)}.`,
        subscription: updatedSub,
        order: {
          orderCode,
          plan: plan.name,
          planCode: plan.code,
          tokensGranted: plan.tokenQuota,
          amount: recordedAmount,
          status: 'completed',
          date: new Date(),
        },
      };
    } catch (err: any) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error(`Error in upgradeSubscription: ${err.message}`);
      throw new InternalServerErrorException(`Lỗi khi nâng cấp gói cước: ${err.message}`);
    }
  }

  /**
   * Tạo đơn hàng ở trạng thái 'pending' trước khi chuyển hướng sang SePay Payment Gateway
   */
  async createPendingOrder(
    userId: number,
    planCode: string,
    paymentMethod = 'sepay_bank_transfer',
  ): Promise<{ orderCode: string; order: any; plan: PlanConfigRecord }> {
    const plan = await this.getPlanByCode(planCode);
    if (!plan) {
      throw new BadRequestException(`Gói cước '${planCode}' không tồn tại. Vui lòng chọn gói hợp lệ.`);
    }

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu để tạo đơn hàng.');
    }

    // 1. Fetch user email
    const userRes = await pool
      .request()
      .input('id', sql.Int, userId)
      .query('SELECT id, username, email, firstName, lastName FROM `Users` WHERE `id` = @id LIMIT 1');
    const user = userRes.recordset?.[0];
    const userEmail = user?.email || null;

    // 2. Generate unique order code: SEPAY_ORDER_PREFIX + 6 số timestamp + 8 số date
    const orderCode = this.generateOrderCode();
    const tokensGranted = plan.tokenQuota;

    // 3. Insert pending order into SubscriptionOrders
    await pool
      .request()
      .input('orderCode', sql.VarChar, orderCode)
      .input('userId', sql.Int, userId)
      .input('planCode', sql.VarChar, plan.code)
      .input('planName', sql.NVarChar, plan.name)
      .input('amount', sql.Decimal(12, 2), plan.price)
      .input('tokensGranted', sql.Int, tokensGranted)
      .input('paymentStatus', sql.VarChar, 'pending')
      .input('paymentMethod', sql.VarChar, paymentMethod)
      .input('userEmail', sql.VarChar, userEmail)
      .input('notes', sql.NVarChar, `Đăng ký gói ${plan.name} qua SePay PG`)
      .query(`
        INSERT INTO \`SubscriptionOrders\` 
          (\`orderCode\`, \`userId\`, \`planCode\`, \`planName\`, \`amount\`, \`tokensGranted\`, \`paymentStatus\`, \`paymentMethod\`, \`userEmail\`, \`notes\`, \`createdAt\`)
        VALUES 
          (@orderCode, @userId, @planCode, @planName, @amount, @tokensGranted, @paymentStatus, @paymentMethod, @userEmail, @notes, NOW())
      `);

    return {
      orderCode,
      order: {
        orderCode,
        userId,
        planCode: plan.code,
        planName: plan.name,
        amount: plan.price,
        tokensGranted,
        paymentStatus: 'pending',
        paymentMethod,
        userEmail,
      },
      plan,
    };
  }

  /** Ghi chú trên đơn cho giao dịch SePay đã kích hoạt đơn (giữ định dạng cũ để đọc được đơn trước migration). */
  private static sepayPaidNote(transactionId: string): string {
    return `Mã GD SePay: ${transactionId}`;
  }

  /** Các phần của cột notes (nối bằng ' | '), để so khớp đúng từng ghi chú thay vì tìm chuỗi con. */
  private static noteParts(notes: unknown): string[] {
    return String(notes ?? '')
      .split(' | ')
      .map((part) => part.trim())
      .filter(Boolean);
  }

  /** Mã giao dịch SePay từ IPN: bắt buộc, tối đa 100 ký tự như cột sepayTransactionId. */
  private normalizeSepayTransactionId(raw: unknown): string {
    const transactionId = String(raw ?? '').trim();
    if (!transactionId) {
      throw codedHttpError(BadRequestException, 'SEPAY_IPN_INVALID', 'Thiếu mã giao dịch SePay (transaction.transaction_id).');
    }
    if (transactionId.length > SEPAY_TRANSACTION_ID_MAX_LENGTH) {
      throw codedHttpError(
        BadRequestException,
        'SEPAY_IPN_INVALID',
        `Mã giao dịch SePay dài quá ${SEPAY_TRANSACTION_ID_MAX_LENGTH} ký tự.`,
      );
    }
    return transactionId;
  }

  /** Đọc và khóa dòng đơn trong giao dịch (SELECT ... FOR UPDATE). Không có đơn thì 404. */
  private async lockOrderForUpdate(tx: IDbTransaction, orderCode: string): Promise<any> {
    const orderRes = await tx
      .request()
      .input('orderCode', sql.VarChar, orderCode)
      .query('SELECT * FROM `SubscriptionOrders` WHERE `orderCode` = @orderCode LIMIT 1 FOR UPDATE');
    const order = orderRes.recordset?.[0];
    if (!order) {
      throw codedHttpError(NotFoundException, 'ORDER_NOT_FOUND', `Đơn hàng '${orderCode}' không tồn tại.`);
    }
    return order;
  }

  /**
   * Giao dịch SePay đã gắn với đơn có phải `transactionId` không. Đơn tạo trước migration
   * 2026_add_sepay_transaction_id.sql chưa có cột này thì đọc ghi chú 'Mã GD SePay: ...'.
   */
  private isOrderTransaction(order: any, transactionId: string): boolean {
    if (order.sepayTransactionId !== null && order.sepayTransactionId !== undefined && order.sepayTransactionId !== '') {
      return String(order.sepayTransactionId) === transactionId;
    }
    return SubscriptionService.noteParts(order.notes).includes(SubscriptionService.sepayPaidNote(transactionId));
  }

  /**
   * Chạy câu UPDATE có ghi sepayTransactionId. Mã giao dịch đã gắn với đơn khác (vi phạm khóa UNIQUE)
   * thì ghi log lỗi để đối soát và trả 409 SEPAY_TRANSACTION_DUPLICATE; giao dịch DB được rollback.
   */
  private async updateOrderWithTransactionId(
    orderCode: string,
    transactionId: string,
    update: () => Promise<{ rowsAffected: number[] }>,
  ): Promise<{ rowsAffected: number[] }> {
    try {
      return await update();
    } catch (err: any) {
      if (!isDuplicateKeyError(err)) throw err;
      this.logger.error(
        `Mã giao dịch SePay ${transactionId} đã gắn với một đơn khác; không cập nhật đơn ${orderCode}. Cần đối soát.`,
      );
      throw codedHttpError(
        ConflictException,
        'SEPAY_TRANSACTION_DUPLICATE',
        `Mã giao dịch SePay ${transactionId} đã được ghi nhận cho một đơn hàng khác; đơn '${orderCode}' không được cập nhật.`,
      );
    }
  }

  /** Nối thêm các ghi chú vào đơn đang bị khóa trong giao dịch. */
  private async appendOrderNotes(tx: IDbTransaction, order: any, notes: string[]): Promise<void> {
    const updatedNotes = [...SubscriptionService.noteParts(order.notes), ...notes].join(' | ');
    await tx
      .request()
      .input('orderCode', sql.VarChar, order.orderCode)
      .input('notes', sql.NVarChar, updatedNotes)
      .query('UPDATE `SubscriptionOrders` SET `notes` = @notes WHERE `orderCode` = @orderCode');
  }

  /**
   * Kích hoạt đơn đã trả tiền khi cổng thanh toán SePay báo ORDER_PAID cho đơn đó.
   *
   * - Mỗi lần tạo checkout là một đơn pending (orderCode = order_invoice_number gửi lên cổng). Đơn
   *   chỉ được kích hoạt khi cổng báo giao dịch của chính đơn đó kèm mã giao dịch SePay.
   * - Số tiền và loại tiền cổng báo phải khớp đơn (VND, đúng số tiền đã gửi lên cổng); lệch thì
   *   không kích hoạt, trả 409 PAYMENT_AMOUNT_MISMATCH và ghi log lỗi để đối soát.
   * - Mã giao dịch được lưu vào cột sepayTransactionId (UNIQUE): một giao dịch SePay chỉ kích hoạt
   *   một đơn. Mã đã gắn với đơn khác thì 409 SEPAY_TRANSACTION_DUPLICATE, ghi log lỗi.
   * - Khóa dòng đơn (SELECT ... FOR UPDATE), đánh dấu completed và cộng gói/token trong cùng một
   *   giao dịch: một bước lỗi thì cả hai cùng rollback, SePay gửi lại IPN vẫn kích hoạt được.
   * - IPN gửi lại cho đơn đã completed thì không cộng token lần nữa. ORDER_PAID của giao dịch đã bị
   *   hủy (TRANSACTION_VOID đến trước) được nhận nhưng không kích hoạt.
   */
  async completePaidOrder(
    orderCode: string,
    payment: SepayPaymentConfirmation,
  ): Promise<{ success: boolean; message: string; order?: any }> {
    const transactionId = this.normalizeSepayTransactionId(payment?.transactionId);
    const paidAmount = Number(payment.paidAmount);
    if (payment.paidAmount === null || payment.paidAmount === '' || !Number.isFinite(paidAmount)) {
      throw codedHttpError(
        BadRequestException,
        'SEPAY_IPN_INVALID',
        `Số tiền thanh toán SePay không hợp lệ (${String(payment.paidAmount)}).`,
      );
    }
    const currency = String(payment.currency ?? '').trim().toUpperCase();

    // Tạo bảng (nếu cần) trước khi mở giao dịch, để DDL không chờ khóa của giao dịch.
    await this.ensureTablesExist();
    const pool = await this.getPool();
    const transactionNote = SubscriptionService.sepayPaidNote(transactionId);

    const outcome = await pool.transaction(async (tx) => {
      const order = await this.lockOrderForUpdate(tx, orderCode);
      const sameTransaction = this.isOrderTransaction(order, transactionId);

      if (order.paymentStatus === 'completed') {
        if (!sameTransaction) {
          // Đơn đã kích hoạt bằng giao dịch khác: không kích hoạt lần hai, để lại dấu vết để đối soát.
          const extraPaidNote = `SePay báo thêm ORDER_PAID: Mã GD ${transactionId} (đơn đã kích hoạt bằng giao dịch khác; cần đối soát hoàn tiền)`;
          this.logger.error(
            `Đơn ${orderCode} đã kích hoạt nhưng SePay báo thêm giao dịch khác (${transactionId}); cần đối soát.`,
          );
          if (!SubscriptionService.noteParts(order.notes).includes(extraPaidNote)) {
            await this.appendOrderNotes(tx, order, [extraPaidNote]);
          }
        }
        return { kind: 'already-completed' as const, order };
      }
      if ((order.paymentStatus === 'cancelled' || order.paymentStatus === 'voided') && sameTransaction) {
        this.logger.warn(
          `ORDER_PAID của giao dịch ${transactionId} (đơn ${orderCode}) đến khi giao dịch đã bị hủy; không kích hoạt.`,
        );
        return { kind: 'transaction-voided' as const, order };
      }
      if (order.paymentStatus !== 'pending') {
        this.logger.error(
          `SePay báo ORDER_PAID (giao dịch ${transactionId}) cho đơn ${orderCode} đang ở trạng thái ` +
            `'${order.paymentStatus}'; không kích hoạt, cần đối soát.`,
        );
        throw codedHttpError(
          ConflictException,
          'ORDER_NOT_PAYABLE',
          `Đơn hàng '${orderCode}' đang ở trạng thái '${order.paymentStatus}', không thể kích hoạt.`,
        );
      }

      // Cổng nhận số tiền đã làm tròn tới đồng (xem PaymentService.createCheckout).
      const expectedAmount = Math.round(Number(order.amount));
      if (currency !== 'VND' || paidAmount !== expectedAmount) {
        this.logger.error(
          `Đơn ${orderCode}: SePay báo ${String(payment.paidAmount)} ${currency || '(không có loại tiền)'} ` +
            `(giao dịch ${transactionId}), đơn cần ${expectedAmount} VND. Không kích hoạt.`,
        );
        throw codedHttpError(
          ConflictException,
          'PAYMENT_AMOUNT_MISMATCH',
          'Số tiền hoặc loại tiền thanh toán không khớp đơn hàng; đơn chưa được kích hoạt.',
        );
      }

      // Đơn đã trả tiền vẫn được kích hoạt nếu gói vừa ngừng bán sau khi tạo đơn.
      const plan = await this.getPlanByCode(order.planCode, { includeInactive: true });
      if (!plan) {
        throw codedHttpError(
          InternalServerErrorException,
          'PLAN_NOT_FOUND',
          `Gói '${order.planCode}' của đơn ${orderCode} không tồn tại.`,
        );
      }
      const startDate = new Date();
      const expiresAt = new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000);
      const tokensGranted = Number(order.tokensGranted || plan.tokenQuota || 0);
      const updatedNotes = [...SubscriptionService.noteParts(order.notes), transactionNote, 'SePay Notification Type: ORDER_PAID']
        .join(' | ');

      const updateOrderRes = await this.updateOrderWithTransactionId(orderCode, transactionId, () =>
        tx
          .request()
          .input('transactionId', sql.VarChar, transactionId)
          .input('notes', sql.NVarChar, updatedNotes)
          .input('orderCode', sql.VarChar, orderCode)
          .query(`
            UPDATE \`SubscriptionOrders\`
            SET \`paymentStatus\` = 'completed', \`sepayTransactionId\` = @transactionId, \`notes\` = @notes
            WHERE \`orderCode\` = @orderCode AND \`paymentStatus\` = 'pending'
          `),
      );
      if ((updateOrderRes.rowsAffected?.[0] || 0) !== 1) {
        throw codedHttpError(
          InternalServerErrorException,
          'ORDER_UPDATE_FAILED',
          `Không cập nhật được trạng thái đơn ${orderCode}.`,
        );
      }

      await tx
        .request()
        .input('userId', sql.Int, order.userId)
        .input('plan', sql.VarChar, order.planCode)
        .input('planType', sql.VarChar, order.planCode === 'max' ? 'enterprise' : 'personal')
        .input('monthlyPrice', sql.Decimal(12, 2), order.amount)
        .input('tokensGranted', sql.Int, tokensGranted)
        .input('minTokenAsk', sql.Int, plan.minTokenAsk || 50)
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

      return { kind: 'activated' as const, order, plan, tokensGranted };
    });

    if (outcome.kind === 'already-completed') {
      this.logger.log(`Đơn hàng ${orderCode} đã được kích hoạt trước đó.`);
      return { success: true, message: 'Đơn hàng đã được kích hoạt trước đó.', order: outcome.order };
    }
    if (outcome.kind === 'transaction-voided') {
      return {
        success: true,
        message: 'Giao dịch SePay này đã bị hủy (TRANSACTION_VOID); đơn không được kích hoạt.',
        order: outcome.order,
      };
    }

    const { order, plan, tokensGranted } = outcome;
    this.logger.log(`Kích hoạt đơn ${orderCode} (gói ${plan.code}) theo giao dịch SePay ${transactionId}.`);

    // Gửi email xác nhận sau khi giao dịch đã commit; lỗi gửi mail không làm hỏng đơn đã kích hoạt.
    if (order.userEmail) {
      const userRes = await pool
        .request()
        .input('id', sql.Int, order.userId)
        .query('SELECT firstName, lastName, username FROM `Users` WHERE `id` = @id LIMIT 1');
      const user = userRes.recordset?.[0];
      const userName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Quý khách';

      MailService.getInstance()
        .sendSubscriptionEmail({
          to: order.userEmail,
          userName,
          planName: plan.name,
          planCode: plan.code,
          price: plan.price,
          tokensGranted,
          minTokenAsk: plan.minTokenAsk,
          canProposeContent: plan.canProposeContent,
          orderCode,
        })
        .catch((err) => {
          this.logger.warn(`Lỗi gửi mail sau khi nhận IPN SePay: ${err.message}`);
        });
    }

    return {
      success: true,
      message: 'Kích hoạt đơn hàng thành công.',
      order: { ...order, paymentStatus: 'completed', sepayTransactionId: transactionId },
    };
  }

  /**
   * Ghi nhận IPN TRANSACTION_VOID (SePay báo giao dịch bị hủy) cho một đơn.
   *
   * Không tự thu hồi gói đã kích hoạt: gói và số dư trước khi kích hoạt không còn lưu để khôi phục, và
   * token có thể đã được dùng. Thay vào đó mọi trường hợp đều để lại dấu vết trên đơn và trong log:
   * - Đơn pending (chưa kích hoạt): chuyển 'cancelled' và lưu mã giao dịch bị hủy; ORDER_PAID của
   *   chính giao dịch đó đến sau sẽ không kích hoạt đơn.
   * - Đơn completed bằng chính giao dịch bị hủy: chuyển 'voided' (không còn tính là đã thu tiền), ghi
   *   chú và ghi log lỗi. Gói đã kích hoạt được giữ cho tới khi quản trị viên xử lý (thu hồi gói hoặc
   *   liên hệ người dùng).
   * - Giao dịch bị hủy không phải giao dịch của đơn, hoặc đơn ở trạng thái khác: giữ trạng thái, ghi
   *   chú và ghi log lỗi để đối soát.
   * - SePay gửi lại cùng thông báo: không ghi thêm.
   * Đơn không tồn tại: 404 ORDER_NOT_FOUND. Mã giao dịch đã gắn với đơn khác: 409 SEPAY_TRANSACTION_DUPLICATE.
   */
  async recordVoidedTransaction(
    orderCode: string,
    rawTransactionId: unknown,
  ): Promise<{ success: true; message: string; paymentStatus: string }> {
    const transactionId = this.normalizeSepayTransactionId(rawTransactionId);
    await this.ensureTablesExist();
    const pool = await this.getPool();
    const voidNote = `SePay TRANSACTION_VOID: Mã GD ${transactionId}`;

    return pool.transaction(async (tx) => {
      const order = await this.lockOrderForUpdate(tx, orderCode);
      const status = String(order.paymentStatus);

      if (SubscriptionService.noteParts(order.notes).includes(voidNote)) {
        return { success: true as const, message: 'Hủy giao dịch này đã được ghi nhận trước đó.', paymentStatus: status };
      }
      const updatedNotes = [...SubscriptionService.noteParts(order.notes), voidNote].join(' | ');

      if (status === 'pending') {
        const res = await this.updateOrderWithTransactionId(orderCode, transactionId, () =>
          tx
            .request()
            .input('transactionId', sql.VarChar, transactionId)
            .input('notes', sql.NVarChar, updatedNotes)
            .input('orderCode', sql.VarChar, orderCode)
            .query(`
              UPDATE \`SubscriptionOrders\`
              SET \`paymentStatus\` = 'cancelled', \`sepayTransactionId\` = @transactionId, \`notes\` = @notes
              WHERE \`orderCode\` = @orderCode AND \`paymentStatus\` = 'pending'
            `),
        );
        if ((res.rowsAffected?.[0] || 0) !== 1) {
          throw codedHttpError(InternalServerErrorException, 'ORDER_UPDATE_FAILED', `Không cập nhật được trạng thái đơn ${orderCode}.`);
        }
        this.logger.warn(`Đơn ${orderCode} chuyển 'cancelled': SePay hủy giao dịch ${transactionId} trước khi đơn được kích hoạt.`);
        return {
          success: true as const,
          message: 'Đã hủy đơn chờ thanh toán do giao dịch SePay bị hủy.',
          paymentStatus: 'cancelled',
        };
      }

      if (status === 'completed' && this.isOrderTransaction(order, transactionId)) {
        const res = await tx
          .request()
          .input('notes', sql.NVarChar, updatedNotes)
          .input('orderCode', sql.VarChar, orderCode)
          .query(`
            UPDATE \`SubscriptionOrders\`
            SET \`paymentStatus\` = 'voided', \`notes\` = @notes
            WHERE \`orderCode\` = @orderCode AND \`paymentStatus\` = 'completed'
          `);
        if ((res.rowsAffected?.[0] || 0) !== 1) {
          throw codedHttpError(InternalServerErrorException, 'ORDER_UPDATE_FAILED', `Không cập nhật được trạng thái đơn ${orderCode}.`);
        }
        this.logger.error(
          `Giao dịch SePay ${transactionId} của đơn ${orderCode} (userId ${order.userId}, gói ${order.planCode}) bị hủy ` +
            `sau khi đơn đã kích hoạt. Đơn chuyển sang 'voided'; gói chưa bị thu hồi, cần quản trị viên xử lý.`,
        );
        return {
          success: true as const,
          message: "Đã ghi nhận hủy giao dịch; đơn chuyển sang 'voided', cần quản trị viên xử lý gói đã kích hoạt.",
          paymentStatus: 'voided',
        };
      }

      // Giao dịch bị hủy không phải giao dịch của đơn, hoặc đơn ở trạng thái khác: chỉ ghi nhận để đối soát.
      await this.appendOrderNotes(tx, order, [
        voidNote,
        `Giao dịch bị hủy không khớp giao dịch của đơn (trạng thái '${status}'); cần đối soát`,
      ]);
      this.logger.error(
        `SePay báo hủy giao dịch ${transactionId} cho đơn ${orderCode} (trạng thái '${status}', giao dịch của đơn: ` +
          `${order.sepayTransactionId ?? '(chưa có)'}); trạng thái đơn giữ nguyên, cần đối soát.`,
      );
      return {
        success: true as const,
        message: 'Đã ghi nhận hủy giao dịch; giao dịch không khớp đơn nên trạng thái đơn giữ nguyên.',
        paymentStatus: status,
      };
    });
  }

  /**
   * Lấy chi tiết đơn hàng (Bill) theo mã đơn hàng
   */
  async getOrderByCode(orderCode: string): Promise<any> {
    const pool = await this.getPool();

    const res = await pool
      .request()
      .input('orderCode', sql.VarChar, orderCode)
      .query(`
        SELECT o.*, u.username, u.email as userAccountEmail
        FROM \`SubscriptionOrders\` o
        LEFT JOIN \`Users\` u ON o.userId = u.id
        WHERE o.\`orderCode\` = @orderCode
        LIMIT 1
      `);

    return res.recordset?.[0] || null;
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
    if (isAdmin) {
      return {
        allowed: true,
        balance: ADMIN_TOKEN_BALANCE,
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
        message: this.buildOutOfTokensMessage(sub.plan, sub.tokenBalance, minTokenAsk),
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
   * Trừ token cho một câu trả lời AI đã tạo xong và ghi TokenUsageLogs, trong cùng một giao dịch.
   *
   * Lượt hỏi đã qua checkTokenAllowance (số dư >= minTokenAsk), nhưng câu trả lời có thể tốn nhiều
   * token hơn số dư còn lại. Khi đó trừ tới hết số dư (về 0) chứ không báo lỗi: câu trả lời vẫn
   * được trả cho người dùng, kèm thông báo hết token (isOutOfTokens). Lượt hỏi kế tiếp bị
   * checkTokenAllowance chặn cho tới khi token được reset lúc 00:00 UTC.
   *
   * Dòng UserSubscriptions được khóa bằng SELECT ... FOR UPDATE, nên các câu hỏi song song của cùng
   * một người dùng trừ lần lượt và tokensBefore/tokensAfter trong log khớp số dư thật.
   * dailyTokensUsed và totalTokensUsed cộng số token thực trừ (tokensCharged), để tokenBalance +
   * dailyTokensUsed vẫn bằng hạn mức ngày; TokenUsageLogs.totalTokens giữ số token mô hình báo.
   *
   * `withinTransaction` (nếu có) chạy trong cùng giao dịch, sau khi đã trừ token, và nhận kết quả trừ:
   * chatbot dùng để lưu câu trả lời. Bước đó lỗi thì toàn bộ giao dịch rollback: không trừ token cho
   * câu trả lời chưa được lưu. Lỗi cơ sở dữ liệu được ném ra, không bỏ qua.
   */
  async recordTokenUsage(
    userId: number,
    data: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      sessionId?: string;
      model: string;
      userQuestion?: string;
      isAdmin?: boolean;
    },
    withinTransaction?: (tx: IDbTransaction, charge: TokenUsageCharge) => Promise<void>,
  ): Promise<TokenUsageCharge> {
    const totalTokens = Number(data.totalTokens);
    if (!Number.isInteger(totalTokens) || totalTokens <= 0) {
      throw codedHttpError(
        InternalServerErrorException,
        'TOKEN_USAGE_INVALID',
        `Số token đã dùng không hợp lệ (${data.totalTokens}).`,
      );
    }
    if (!data.model) {
      throw codedHttpError(InternalServerErrorException, 'TOKEN_USAGE_INVALID', 'Thiếu tên mô hình khi ghi nhận token.');
    }
    const pool = await this.getPool();

    if (data.isAdmin) {
      // Quản trị viên không bị trừ token; vẫn ghi log để kiểm toán.
      const adminCharge: TokenUsageCharge = {
        tokensUsed: totalTokens,
        tokensCharged: 0,
        tokensBefore: ADMIN_TOKEN_BALANCE,
        tokensAfter: ADMIN_TOKEN_BALANCE,
        isOutOfTokens: false,
        plan: 'admin',
        minTokenAsk: 0,
      };
      await pool.transaction(async (tx) => {
        await this.insertTokenUsageLog(tx.request(), userId, data, totalTokens, ADMIN_TOKEN_BALANCE, ADMIN_TOKEN_BALANCE);
        if (withinTransaction) await withinTransaction(tx, adminCharge);
      });
      return adminCharge;
    }

    // Áp dụng reset token ngày (00:00 UTC) và kết thúc chu kỳ trước khi trừ.
    const sub = await this.getUserSubscription(userId);
    const minTokenAsk = sub.minTokenAsk || 50;

    return pool.transaction(async (tx) => {
      const locked = await tx
        .request()
        .input('userId', sql.Int, userId)
        .query('SELECT `tokenBalance` FROM `UserSubscriptions` WHERE `userId` = @userId FOR UPDATE');
      const row = locked.recordset?.[0];
      if (!row) {
        throw codedHttpError(
          InternalServerErrorException,
          'SUBSCRIPTION_NOT_FOUND',
          'Không tìm thấy gói cước của người dùng để trừ token.',
        );
      }

      const tokensBefore = Math.max(0, Number(row.tokenBalance) || 0);
      const tokensCharged = Math.min(tokensBefore, totalTokens);
      const tokensAfter = tokensBefore - tokensCharged;

      await tx
        .request()
        .input('userId', sql.Int, userId)
        .input('tokenBalance', sql.Int, tokensAfter)
        .input('tokensCharged', sql.Int, tokensCharged)
        .query(`
          UPDATE \`UserSubscriptions\`
          SET \`tokenBalance\` = @tokenBalance,
              \`dailyTokensUsed\` = \`dailyTokensUsed\` + @tokensCharged,
              \`totalTokensUsed\` = \`totalTokensUsed\` + @tokensCharged,
              \`updatedAt\` = NOW()
          WHERE \`userId\` = @userId
        `);

      await this.insertTokenUsageLog(tx.request(), userId, data, totalTokens, tokensBefore, tokensAfter);

      const charge: TokenUsageCharge = {
        tokensUsed: totalTokens,
        tokensCharged,
        tokensBefore,
        tokensAfter,
        isOutOfTokens: tokensAfter < minTokenAsk,
        plan: sub.plan,
        minTokenAsk,
      };
      if (withinTransaction) await withinTransaction(tx, charge);
      return charge;
    });
  }

  private async insertTokenUsageLog(
    request: IDbRequest,
    userId: number,
    data: { promptTokens: number; completionTokens: number; sessionId?: string; model: string; userQuestion?: string },
    totalTokens: number,
    tokensBefore: number,
    tokensAfter: number,
  ): Promise<void> {
    await request
      .input('userId', sql.Int, userId)
      .input('sessionId', sql.VarChar, data.sessionId || null)
      .input('promptTokens', sql.Int, data.promptTokens || 0)
      .input('completionTokens', sql.Int, data.completionTokens || 0)
      .input('totalTokens', sql.Int, totalTokens)
      .input('tokensBefore', sql.Int, tokensBefore)
      .input('tokensAfter', sql.Int, tokensAfter)
      .input('model', sql.VarChar, data.model.substring(0, 100))
      .input('userQuestion', sql.NVarChar, (data.userQuestion || '').substring(0, 990))
      .query(`
        INSERT INTO \`TokenUsageLogs\`
          (\`userId\`, \`sessionId\`, \`promptTokens\`, \`completionTokens\`, \`totalTokens\`, \`tokensBefore\`, \`tokensAfter\`, \`model\`, \`userQuestion\`, \`createdAt\`)
        VALUES
          (@userId, @sessionId, @promptTokens, @completionTokens, @totalTokens, @tokensBefore, @tokensAfter, @model, @userQuestion, NOW())
      `);
  }

  /**
   * Get purchase order logs of user
   */
  async getUserOrders(userId: number): Promise<any[]> {
    await this.ensureTablesExist();
    const pool = await this.getPool();
    const res = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query('SELECT * FROM `SubscriptionOrders` WHERE `userId` = @userId ORDER BY `createdAt` DESC');
    return res.recordset || [];
  }

  /**
   * Check if user is eligible to propose news or documents (Pro, Max, or Admin)
   */
  async canUserProposeContent(userId: number, isAdmin = false): Promise<boolean> {
    if (isAdmin) return true;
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
