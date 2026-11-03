import {
  Injectable,
  InternalServerErrorException,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { sql, poolPromise } from '../../core/database/database.provider';
import {
  SubscriptionService,
  calculateCycleEndUtc,
  getUtcDateString,
  formatUtcDate,
} from '../subscription/subscription.service';
import { MailService } from '../../core/mail/mail.service';

const { SePayPgClient } = require('sepay-pg-node');

export interface SePayWebhookPayload {
  timestamp?: number;
  notification_type?: string;
  order?: {
    order_invoice_number: string;
    order_status: string;
    order_amount: number;
    currency?: string;
    transaction_id?: string;
  };
  transaction?: {
    id: string;
    amount: number;
    payment_method?: string;
    status?: string;
    transaction_date?: string;
  };
  customer?: any;
  [key: string]: any;
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private sepayClient: any;

  constructor(private readonly subscriptionService: SubscriptionService) {
    const env = (process.env.SEPAY_ENV || 'sandbox') as 'sandbox' | 'production';
    const merchantId = process.env.SEPAY_MERCHANT_ID || 'SP_TEST_MERCHANT_ID';
    const secretKey = process.env.SEPAY_SECRET_KEY || 'SP_TEST_MERCHANT_SECRET_KEY';

    try {
      this.sepayClient = new SePayPgClient({
        env,
        merchant_id: merchantId,
        secret_key: secretKey,
      });
      this.logger.log(`Initialized SePayPgClient with env=${env}, merchant_id=${merchantId}`);
    } catch (err: any) {
      this.logger.error(`Failed to initialize SePayPgClient: ${err.message}`);
    }
  }

  /**
   * Tạo phiên thanh toán cho gói cước (VietQR SePay PG)
   */
  async createCheckout(userId: number, planCode: string) {
    const plan = await this.subscriptionService.getPlanByCode(planCode);
    if (!plan) {
      throw new BadRequestException(
        `Gói cước '${planCode}' không tồn tại. Vui lòng chọn một trong các gói: plus, pro, max.`,
      );
    }

    // 1. Kiểm tra chính sách: Chặn đăng ký nhiều gói trong 1 tháng / Kiểm tra Nâng cấp gói
    const currentSub = await this.subscriptionService.getUserSubscription(userId);
    this.subscriptionService.validateSubscriptionRequest(currentSub, planCode);

    // 2. Config giá = 0: cho user đăng ký luôn không cần quét mã qr nhằm tránh gặp lỗi khi chuyển tiền
    if (Number(plan.price) <= 0) {
      this.logger.log(`Plan ${planCode} price is 0. Upgrading directly without QR code.`);
      return await this.subscriptionService.upgradeSubscription(userId, planCode);
    }

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu để tạo thanh toán.');
    }

    // 1. Lấy thông tin user (đảm bảo userId hợp lệ với Foreign Key)
    const targetUserId = userId === 999999 ? 1 : userId;
    const userRes = await pool
      .request()
      .input('id', sql.Int, targetUserId)
      .query('SELECT id, username, email, firstName, lastName FROM `Users` WHERE `id` = @id LIMIT 1');

    const user = userRes.recordset?.[0];
    const finalUserId = user ? user.id : 1;
    const userEmail = user?.email || null;

    // 2. Tạo mã hóa đơn / đơn hàng duy nhất (Khớp với bộ lọc tiền tố SePay, mặc định HGHGI)
    const orderPrefix = process.env.SEPAY_ORDER_PREFIX || 'HGHGI';
    const orderCode = `${orderPrefix}${Date.now().toString().slice(-6)}${finalUserId}`;
    const amount = Number(plan.price);
    const orderDescription = `Thanh toan goi ${plan.name} (${orderCode})`.substring(0, 250);

    // 3. Lưu đơn hàng vào SubscriptionOrders với paymentStatus = 'pending'
    await pool
      .request()
      .input('orderCode', sql.VarChar, orderCode)
      .input('userId', sql.Int, finalUserId)
      .input('planCode', sql.VarChar, plan.code)
      .input('planName', sql.NVarChar, plan.name)
      .input('amount', sql.Decimal(12, 2), amount)
      .input('tokensGranted', sql.Int, plan.tokenQuota)
      .input('paymentStatus', sql.VarChar, 'pending')
      .input('paymentMethod', sql.VarChar, 'BANK_TRANSFER')
      .input('userEmail', sql.VarChar, userEmail)
      .input('notes', sql.NVarChar, `Chờ thanh toán qua SePay VietQR cho gói ${plan.name}`)
      .query(`
        INSERT INTO \`SubscriptionOrders\`
          (\`orderCode\`, \`userId\`, \`planCode\`, \`planName\`, \`amount\`, \`tokensGranted\`, \`paymentStatus\`, \`paymentMethod\`, \`userEmail\`, \`notes\`, \`createdAt\`)
        VALUES
          (@orderCode, @userId, @planCode, @planName, @amount, @tokensGranted, @paymentStatus, @paymentMethod, @userEmail, @notes, NOW())
      `);

    // 4. Sinh URL và form fields từ SePay SDK
    const successUrl = `${process.env.FRONTEND_URL || 'https://forestrylaw.app'}/payment/result?orderCode=${orderCode}&status=success`;

    const formFields = this.sepayClient.checkout.initOneTimePaymentFields({
      operation: 'PURCHASE',
      payment_method: 'BANK_TRANSFER', // Quét mã VietQR SePay
      order_invoice_number: orderCode,
      order_amount: amount,
      currency: 'VND',
      order_description: orderDescription,
      success_url: successUrl,
    });

    const checkoutUrl = this.sepayClient.checkout.initCheckoutUrl();

    // Thông tin ngân hàng nhận thanh toán VietQR
    const bankName = process.env.SEPAY_BANK_NAME || 'MBBank';
    const bankAccount = process.env.SEPAY_BANK_ACCOUNT || '0987654321';
    const accountName = process.env.SEPAY_ACCOUNT_NAME || 'CONG TY LUAT LAM NGHIEP';

    // Tạo link ảnh VietQR chuẩn (hỗ trợ hiển thị trực tiếp trong Popup)
    const qrCodeUrl = `https://qr.sepay.vn/img?acc=${bankAccount}&bank=${bankName}&amount=${amount}&des=${orderCode}`;

    this.logger.log(`Created checkout order ${orderCode} for user ${userId}, amount ${amount}`);

    return {
      message: 'Khởi tạo đơn hàng thanh toán thành công',
      orderCode,
      planCode: plan.code,
      planName: plan.name,
      amount,
      tokensGranted: plan.tokenQuota,
      checkoutUrl,
      formFields,
      qrCodeUrl,
      bankInfo: {
        bankName,
        bankAccount,
        accountName,
      },
    };
  }

  /**
   * Xác thực Webhook HMAC-SHA256 và X-Secret-Key từ SePay
   */
  verifyWebhook(headers: Record<string, any>, rawBody: Buffer | string): boolean {
    const webhookSecret = process.env.SEPAY_WEBHOOK_SECRET || 'whsec_LbPXjyPQ8XJdu0lMSTkw7spRviYx9PAY';
    const secretKey = process.env.SEPAY_SECRET_KEY || 'SP_TEST_MERCHANT_SECRET_KEY';

    const sigHeader = headers['x-sepay-signature'] || headers['x-signature'];
    const timestampHeader = headers['x-sepay-timestamp'] || headers['x-timestamp'];
    const xSecretKey = headers['x-secret-key'];

    // Cách 1: Xác thực qua HMAC-SHA256 với X-SePay-Signature & X-SePay-Timestamp
    if (sigHeader && timestampHeader && rawBody) {
      const timestamp = Number(timestampHeader);
      const currentTime = Math.floor(Date.now() / 1000);

      // Kiểm tra timestamp trong vòng 5 phút (300 giây) để chống Replay Attack
      if (Math.abs(currentTime - timestamp) > 300) {
        this.logger.warn(`Webhook timestamp out of allowed range: timestamp=${timestamp}, current=${currentTime}`);
        return false;
      }

      const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
      const dataToSign = `${timestamp}.${bodyStr}`;

      const computedHash = crypto
        .createHmac('sha256', webhookSecret)
        .update(dataToSign)
        .digest('hex');

      const expectedSignature = `sha256=${computedHash}`;

      // So sánh an toàn chống Timing Attack
      try {
        const sigBuffer = Buffer.from(String(sigHeader));
        const expectedBuffer = Buffer.from(expectedSignature);
        if (sigBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
          return true;
        }

        // Trường hợp header chỉ chứa hex digest mà không có tiền tố 'sha256='
        const rawHexBuffer = Buffer.from(computedHash);
        if (sigBuffer.length === rawHexBuffer.length && crypto.timingSafeEqual(sigBuffer, rawHexBuffer)) {
          return true;
        }
      } catch (err: any) {
        this.logger.warn(`HMAC timingSafeEqual failed: ${err.message}`);
      }
    }

    // Cách 2: Xác thực qua header X-Secret-Key nếu SePay gửi chế độ IPN Secret Key
    if (xSecretKey && (xSecretKey === secretKey || xSecretKey === webhookSecret)) {
      return true;
    }

    return false;
  }

  /**
   * Xử lý webhook từ SePay (Idempotent - Chống cộng token trùng lặp)
   */
  async handleWebhook(headers: Record<string, any>, rawBody: Buffer | string, payload: SePayWebhookPayload) {
    const isValid = this.verifyWebhook(headers, rawBody);
    if (!isValid) {
      this.logger.warn('Unauthorized webhook received from SePay: Invalid signature or secret key');
      throw new UnauthorizedException('Chữ ký hoặc secret key webhook không hợp lệ.');
    }

    let orderInvoiceNumber =
      payload.order?.order_invoice_number ||
      payload.order_invoice_number ||
      (payload as any).orderCode ||
      (payload as any).code;

    // Nếu SePay gửi Webhook biến động số dư / VA, thử trích xuất mã đơn từ nội dung chuyển khoản
    if (!orderInvoiceNumber && ((payload as any).content || (payload as any).description)) {
      const contentStr = String((payload as any).content || (payload as any).description);
      const match = contentStr.match(/(HGHGI[A-Za-z0-9_-]+|ORD-[A-Za-z0-9_-]+)/i);
      if (match) {
        orderInvoiceNumber = match[1];
      }
    }

    if (!orderInvoiceNumber) {
      this.logger.warn(`Webhook missing order_invoice_number: ${JSON.stringify(payload)}`);
      throw new BadRequestException('Webhook thiếu mã đơn hàng order_invoice_number');
    }

    const notificationType = payload.notification_type || 'ORDER_PAID';
    const orderStatus = payload.order?.order_status || payload.order_status || 'CAPTURED';
    const transferType = (payload as any).transferType;
    const transferAmount = Number((payload as any).transferAmount || 0);

    this.logger.log(
      `Processing SePay Webhook for invoice ${orderInvoiceNumber}, type=${notificationType}, status=${orderStatus}, transferAmount=${transferAmount}`,
    );

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu để xử lý webhook.');
    }

    // 1. Kiểm tra đơn hàng trong SubscriptionOrders
    let orderRes = await pool
      .request()
      .input('orderCode', sql.VarChar, orderInvoiceNumber)
      .query('SELECT * FROM `SubscriptionOrders` WHERE `orderCode` = @orderCode LIMIT 1');

    let order = orderRes.recordset?.[0];

    // Nếu tìm chính xác không thấy, thử tìm partial match nếu mã nằm trong orderCode
    if (!order && orderInvoiceNumber) {
      const partialRes = await pool
        .request()
        .input('orderPattern', sql.VarChar, `%${orderInvoiceNumber}%`)
        .query('SELECT * FROM `SubscriptionOrders` WHERE `orderCode` LIKE @orderPattern ORDER BY id DESC LIMIT 1');
      order = partialRes.recordset?.[0];
      if (order) {
        orderInvoiceNumber = order.orderCode;
      }
    }

    if (!order) {
      this.logger.warn(`Order not found for code: ${orderInvoiceNumber}`);
      throw new NotFoundException(`Không tìm thấy đơn hàng ${orderInvoiceNumber}`);
    }

    // 2. Chống xử lý trùng lặp (Idempotency): Nếu đã hoàn thành thì bỏ qua
    if (order.paymentStatus === 'completed') {
      this.logger.log(`Order ${orderInvoiceNumber} already completed. Skipping activation.`);
      return { success: true, message: 'Đơn hàng đã được xử lý trước đó.' };
    }

    // 3. Kiểm tra xem sự kiện có phải thanh toán thành công hay không (Hỗ trợ cả SePay PG & SePay VA Webhook)
    const isPaid =
      notificationType === 'ORDER_PAID' ||
      orderStatus === 'CAPTURED' ||
      orderStatus === 'COMPLETED' ||
      orderStatus === 'PAID' ||
      transferType === 'in' ||
      transferAmount > 0;

    if (!isPaid) {
      this.logger.log(`Order ${orderInvoiceNumber} status update: ${orderStatus}. No token grant needed.`);
      await pool
        .request()
        .input('orderCode', sql.VarChar, orderInvoiceNumber)
        .input('paymentStatus', sql.VarChar, String(orderStatus).toLowerCase())
        .query('UPDATE `SubscriptionOrders` SET `paymentStatus` = @paymentStatus WHERE `orderCode` = @orderCode');
      return { success: true, message: `Cập nhật trạng thái đơn hàng: ${orderStatus}` };
    }

    return this.activateOrderAndGrantTokens(orderInvoiceNumber);
  }

  /**
   * Kích hoạt gói cước & cộng token cho đơn hàng (Idempotent - Chống cộng trùng lặp)
   */
  async activateOrderAndGrantTokens(orderInvoiceNumber: string, customNotes?: string) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu để kích hoạt đơn hàng.');
    }

    // 1. Kiểm tra đơn hàng trong SubscriptionOrders
    const orderRes = await pool
      .request()
      .input('orderCode', sql.VarChar, orderInvoiceNumber)
      .query('SELECT * FROM `SubscriptionOrders` WHERE `orderCode` = @orderCode LIMIT 1');

    const order = orderRes.recordset?.[0];
    if (!order) {
      this.logger.warn(`Order not found for code: ${orderInvoiceNumber}`);
      throw new NotFoundException(`Không tìm thấy đơn hàng ${orderInvoiceNumber}`);
    }

    // 2. Chống xử lý trùng lặp (Idempotency)
    if (order.paymentStatus === 'completed') {
      this.logger.log(`Order ${orderInvoiceNumber} already completed. Skipping activation.`);
      return { success: true, message: 'Đơn hàng đã được kích hoạt trước đó.', orderCode: orderInvoiceNumber };
    }

    // 3. Kích hoạt gói cước: tính chu kỳ kết thúc chính xác vào 00:00:00 UTC của ngày cuối chu kỳ
    const userId = Number(order.userId);
    const plan = await this.subscriptionService.getPlanByCode(order.planCode);
    const tokensGranted = plan ? plan.tokenQuota : Number(order.tokensGranted || 0);
    const currentSub = await this.subscriptionService.getUserSubscription(userId);

    const expiresAt = calculateCycleEndUtc(30);
    const todayUtc = getUtcDateString();

    let upgradedFromPlan: string | null = null;
    let oldPlanExpiresAt: Date | null = null;
    let newDailyBalance = tokensGranted;

    if (currentSub.plan !== 'free' && currentSub.expiresAt && new Date() < new Date(currentSub.expiresAt)) {
      upgradedFromPlan = currentSub.plan;
      oldPlanExpiresAt = currentSub.expiresAt;
      const usedToday = currentSub.dailyTokensUsed || 0;
      newDailyBalance = Math.max(currentSub.tokenBalance, tokensGranted - usedToday);
    }

    const canPropose = Boolean(plan?.canProposeContent || ['pro', 'max'].includes(order.planCode));

    // Cập nhật UserSubscriptions với ưu đãi gói mới tính từ thời điểm đăng ký, ưu đãi gói cũ bảo lưu đến oldPlanExpiresAt
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .input('plan', sql.VarChar, order.planCode)
      .input('planType', sql.VarChar, order.planCode === 'max' ? 'enterprise' : 'personal')
      .input('monthlyPrice', sql.Decimal(12, 2), order.amount)
      .input('tokenBalance', sql.Int, newDailyBalance)
      .input('dailyTokensUsed', sql.Int, currentSub.dailyTokensUsed || 0)
      .input('lastResetDate', sql.VarChar, todayUtc)
      .input('minTokenAsk', sql.Int, plan?.minTokenAsk || 50)
      .input('canProposeContent', sql.Bit, canPropose ? 1 : 0)
      .input('expiresAt', sql.DateTime, expiresAt)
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

    // Cập nhật SubscriptionOrders sang completed
    const notes = customNotes || `Thanh toán VietQR SePay thành công. Đã cộng +${tokensGranted} token.`;
    await pool
      .request()
      .input('orderCode', sql.VarChar, orderInvoiceNumber)
      .input('notes', sql.NVarChar, notes)
      .query(`
        UPDATE \`SubscriptionOrders\` 
        SET \`paymentStatus\` = 'completed', 
            \`notes\` = @notes 
        WHERE \`orderCode\` = @orderCode
      `);

    // 4. Gửi email xác nhận thanh toán & kích hoạt gói
    try {
      const userRes = await pool
        .request()
        .input('id', sql.Int, userId)
        .query('SELECT id, username, email, firstName, lastName FROM `Users` WHERE `id` = @id LIMIT 1');

      const user = userRes.recordset?.[0];
      const userEmail = order.userEmail || user?.email;
      const userName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Quý khách';

      if (userEmail) {
        MailService.getInstance()
          .sendSubscriptionEmail({
            to: userEmail,
            userName,
            planName: order.planName,
            planCode: order.planCode,
            price: Number(order.amount),
            tokensGranted,
            minTokenAsk: plan?.minTokenAsk || 50,
            canProposeContent: Boolean(plan?.canProposeContent),
            orderCode: orderInvoiceNumber,
          })
          .catch((mailErr) => {
            this.logger.warn(`Failed to send activation email: ${mailErr.message}`);
          });
      }
    } catch (mailErr: any) {
      this.logger.warn(`Error dispatching email: ${mailErr.message}`);
    }

    this.logger.log(`Successfully completed order ${orderInvoiceNumber} and granted ${tokensGranted} tokens to user ${userId}`);

    return {
      success: true,
      message: 'Kích hoạt gói cước và cộng token thành công',
      orderCode: orderInvoiceNumber,
    };
  }

  /**
   * Lấy chi tiết hóa đơn (Bill) theo orderCode
   */
  async getOrderByCode(orderCode: string, userId?: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    }

    const res = await pool
      .request()
      .input('orderCode', sql.VarChar, orderCode)
      .query(`
        SELECT o.*, u.username, u.email as userAccountEmail, u.firstName, u.lastName
        FROM \`SubscriptionOrders\` o
        LEFT JOIN \`Users\` u ON o.userId = u.id
        WHERE o.orderCode = @orderCode
        LIMIT 1
      `);

    const order = res.recordset?.[0];
    if (!order) {
      throw new NotFoundException(`Không tìm thấy đơn hàng có mã ${orderCode}`);
    }

    // Bảo mật: Nếu có userId kiểm tra tính sở hữu đơn hàng (trừ khi là admin)
    if (userId && Number(order.userId) !== Number(userId) && userId !== 1 && userId !== 999999) {
      throw new UnauthorizedException('Bạn không có quyền xem thông tin đơn hàng này.');
    }

    return {
      orderCode: order.orderCode,
      userId: order.userId,
      customerName: [order.firstName, order.lastName].filter(Boolean).join(' ') || order.username || 'Khách hàng',
      userEmail: order.userEmail || order.userAccountEmail,
      planCode: order.planCode,
      planName: order.planName,
      amount: Number(order.amount),
      tokensGranted: Number(order.tokensGranted),
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      notes: order.notes,
      createdAt: order.createdAt,
    };
  }
}

