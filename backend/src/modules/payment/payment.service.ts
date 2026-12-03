import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
  UnauthorizedException,
  InternalServerErrorException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { SePayPgClient } from 'sepay-pg-node';
import { SubscriptionService } from '../subscription/subscription.service';
import { isAdminUser } from '../../common/utils/admin.util';
import { readRequiredEnv, stripTrailingSlash } from '../../common/utils/env.util';

/** Biến môi trường bắt buộc để tạo phiên thanh toán. Không có giá trị mặc định nào trong mã. */
const SEPAY_CHECKOUT_ENV = [
  'SEPAY_ENV',
  'SEPAY_MERCHANT_ID',
  'SEPAY_SECRET_KEY',
  'SEPAY_BANK_NAME',
  'SEPAY_BANK_ACCOUNT',
  'SEPAY_ACCOUNT_NAME',
  'FRONTEND_URL',
] as const;

/** Biến môi trường bắt buộc để xác thực webhook SePay. */
const SEPAY_WEBHOOK_ENV = ['SEPAY_WEBHOOK_SECRET'] as const;

@Injectable()
export class PaymentService implements OnModuleInit {
  private readonly logger = new Logger(PaymentService.name);

  constructor(private readonly subscriptionService: SubscriptionService) { }

  /**
   * Báo ngay khi khởi động nếu thiếu cấu hình SePay. Máy chủ vẫn chạy các tính năng khác,
   * còn mọi request thanh toán/webhook trả lỗi nêu tên biến thiếu cho tới khi bổ sung.
   */
  onModuleInit() {
    for (const check of [() => this.getCheckoutConfig(), () => this.getWebhookSecret()]) {
      try {
        check();
      } catch (err: any) {
        this.logger.error(err.message);
      }
    }
  }

  /**
   * Cấu hình tạo phiên thanh toán SePay. Thiếu biến nào thì ném lỗi nêu tên biến đó.
   */
  private getCheckoutConfig() {
    const values = readRequiredEnv(SEPAY_CHECKOUT_ENV, 'Cổng thanh toán SePay');
    const env = values.SEPAY_ENV;
    if (env !== 'sandbox' && env !== 'production') {
      throw new ServiceUnavailableException(`SEPAY_ENV phải là 'sandbox' hoặc 'production' (đang là '${env}').`);
    }
    return {
      env: env as 'sandbox' | 'production',
      merchantId: values.SEPAY_MERCHANT_ID,
      secretKey: values.SEPAY_SECRET_KEY,
      bankName: values.SEPAY_BANK_NAME,
      bankAccount: values.SEPAY_BANK_ACCOUNT,
      accountName: values.SEPAY_ACCOUNT_NAME,
      frontendUrl: stripTrailingSlash(values.FRONTEND_URL),
    };
  }

  /**
   * Secret xác thực webhook SePay. Thiếu thì ném lỗi, không dùng secret viết cứng.
   */
  private getWebhookSecret(): string {
    return readRequiredEnv(SEPAY_WEBHOOK_ENV, 'Webhook SePay').SEPAY_WEBHOOK_SECRET;
  }

  /**
   * Origin dùng cho success/error/cancel URL sau khi thanh toán.
   * Mặc định là FRONTEND_URL. Client chỉ được chọn origin khác khi origin đó trùng FRONTEND_URL
   * hoặc một mục trong CORS_ORIGINS; ngoài danh sách thì báo lỗi.
   */
  private resolveRedirectOrigin(frontendUrl: string, clientOrigin?: string): string {
    if (!clientOrigin) return frontendUrl;
    const requested = stripTrailingSlash(clientOrigin.trim());
    const allowed = new Set(
      [frontendUrl, ...(process.env.CORS_ORIGINS ?? '').split(',')]
        .map((origin) => stripTrailingSlash(origin.trim()))
        .filter(Boolean),
    );
    if (!allowed.has(requested)) {
      throw new BadRequestException(`clientOrigin '${requested}' không nằm trong FRONTEND_URL hoặc CORS_ORIGINS.`);
    }
    return requested;
  }

  /**
   * Tạo phiên thanh toán cho gói cước (Duy nhất phương thức BANK_TRANSFER - Quét mã VietQR SePay)
   */
  async createCheckout(userId: number, planCode: string, clientOrigin?: string) {
    const plan = await this.subscriptionService.getPlanByCode(planCode);
    if (!plan) {
      throw new BadRequestException(`Gói cước '${planCode}' không tồn tại.`);
    }

    // Nếu là gói cước miễn phí (0đ), kích hoạt trực tiếp
    if (plan.price <= 0) {
      const upgradeRes = await this.subscriptionService.upgradeSubscription(userId, planCode);
      return {
        isFree: true,
        message: 'Kích hoạt gói cước miễn phí thành công',
        orderCode: upgradeRes.order?.orderCode,
        subscription: upgradeRes.subscription,
      };
    }

    // Đọc cấu hình trước khi tạo đơn, để thiếu cấu hình thì không sinh đơn pending mồ côi.
    const { env, merchantId, secretKey, bankName, bankAccount, accountName, frontendUrl } = this.getCheckoutConfig();
    const baseUrl = this.resolveRedirectOrigin(frontendUrl, clientOrigin);

    // 1. Tạo đơn hàng pending trong database
    const { orderCode } = await this.subscriptionService.createPendingOrder(
      userId,
      plan.code,
      'sepay_bank_transfer',
    );

    // 2. URL chuyển hướng sau thanh toán
    const successUrl = `${baseUrl}/payment/result?orderCode=${orderCode}&status=success`;
    const errorUrl = `${baseUrl}/payment/result?orderCode=${orderCode}&status=error`;
    const cancelUrl = `${baseUrl}/payment/result?orderCode=${orderCode}&status=cancel`;

    try {
      // 3. Khởi tạo SePay PG Client
      const client = new SePayPgClient({
        env,
        merchant_id: merchantId,
        secret_key: secretKey,
      });

      const checkoutUrl = client.checkout.initCheckoutUrl();

      // Cố định payment_method là 'BANK_TRANSFER' (quét mã VietQR SePay) theo yêu cầu người dùng
      const checkoutFormfields = client.checkout.initOneTimePaymentFields({
        operation: 'PURCHASE',
        payment_method: 'BANK_TRANSFER',
        order_invoice_number: orderCode,
        order_amount: Math.round(Number(plan.price)),
        currency: 'VND',
        order_description: `Thanh toan don hang ${orderCode} - Goi ${plan.name}`,
        success_url: successUrl,
        error_url: errorUrl,
        cancel_url: cancelUrl,
      });

      this.logger.log(`Tạo checkout SePay thành công cho đơn ${orderCode} (UserId: ${userId}, Plan: ${plan.code})`);

      const amountRounded = Math.round(Number(plan.price));
      const qrCodeUrl = `https://qr.sepay.vn/img?acc=${encodeURIComponent(bankAccount)}&bank=${encodeURIComponent(bankName)}&amount=${amountRounded}&des=${encodeURIComponent(orderCode)}`;

      return {
        isFree: false,
        orderCode,
        planName: plan.name,
        amount: plan.price,
        tokensGranted: Number(plan.tokenQuota || 0),
        checkoutUrl,
        checkoutFormfields,
        bankInfo: {
          bankName,
          bankAccount,
          accountName,
        },
        qrCodeUrl,
      };
    } catch (err: any) {
      this.logger.error(`Lỗi khi tạo checkout với SePay SDK: ${err.message}`);
      throw new InternalServerErrorException(
        `Không thể khởi tạo cổng thanh toán SePay. Vui lòng kiểm tra SEPAY_MERCHANT_ID và SEPAY_SECRET_KEY trong file .env. Chi tiết: ${err.message}`,
      );
    }
  }

  /**
   * Xác thực chữ ký HMAC-SHA256 và xử lý Webhook IPN từ SePay
   */
  async processWebhook(
    rawBody: Buffer | string,
    signatureHeader?: string,
    timestampHeader?: string | number,
  ) {
    const webhookSecret = this.getWebhookSecret();

    if (!signatureHeader || !timestampHeader) {
      this.logger.warn('Webhook SePay bị từ chối: Thiếu X-SePay-Signature hoặc X-SePay-Timestamp');
      throw new UnauthorizedException('Missing signature or timestamp headers');
    }

    // 1. Kiểm tra chống Replay Attack (không lệch quá 300 giây)
    const timestamp = Number(timestampHeader);
    const currentTimestamp = Math.floor(Date.now() / 1000);
    if (isNaN(timestamp) || Math.abs(currentTimestamp - timestamp) > 300) {
      this.logger.warn(`Webhook SePay bị từ chối do lệch timestamp quá lớn: ${timestamp} so với ${currentTimestamp}`);
      throw new UnauthorizedException('Timestamp drift too large (over 5 minutes)');
    }

    // 2. Lấy chuỗi raw body dạng utf8
    const rawString = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
    if (!rawString) {
      throw new BadRequestException('Empty webhook payload');
    }

    // 3. Tái tạo chữ ký HMAC-SHA256
    const signedPayload = `${timestamp}.${rawString}`;
    const computedHmac = crypto
      .createHmac('sha256', webhookSecret)
      .update(signedPayload, 'utf8')
      .digest('hex');

    const expectedSignature = `sha256=${computedHmac}`;

    // 4. So sánh chuỗi an toàn chống Timing Attack
    const signatureBuffer = Buffer.from(signatureHeader);
    const expectedBuffer = Buffer.from(expectedSignature);

    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      // Không ghi chữ ký mong đợi vào log: ai đọc được log có thể dùng lại nó trong cửa sổ 300 giây.
      this.logger.warn('Webhook SePay bị từ chối: chữ ký HMAC không hợp lệ.');
      throw new UnauthorizedException('Invalid HMAC-SHA256 signature');
    }

    // 5. Parse JSON payload hợp lệ
    let payload: any;
    try {
      payload = JSON.parse(rawString);
    } catch {
      throw new BadRequestException('Invalid JSON payload');
    }

    this.logger.log(`Xác thực SePay Webhook thành công: ${JSON.stringify(payload)}`);

    // 6. Trích xuất mã đơn hàng
    // SePay PG IPN format: payload.order.order_invoice_number
    // SePay Bank Push format: payload.code
    const orderCode =
      payload.order?.order_invoice_number ||
      payload.order_invoice_number ||
      payload.code;

    if (!orderCode) {
      this.logger.warn('Webhook payload không tìm thấy order_invoice_number');
      return { success: true, message: 'Received but no orderCode identified' };
    }

    const transactionId =
      payload.transaction?.id ||
      payload.order?.order_id ||
      payload.id ||
      payload.referenceCode;

    // 7. Kích hoạt đơn hàng trong Database
    const result = await this.subscriptionService.completePaidOrder(orderCode, {
      transactionId: transactionId ? String(transactionId) : undefined,
      notes: `SePay Notification Type: ${payload.notification_type || 'TRANSACTION_PAID'}`,
    });

    return {
      success: true,
      message: result.message,
    };
  }

  /**
   * Lấy chi tiết đơn hàng (Bill thanh toán) để hiển thị cho người dùng
   * Chặn IDOR: Chỉ chủ đơn hàng hoặc Admin mới có quyền xem
   */
  async getOrderDetails(orderCode: string, currentUser?: { id: number; role?: string; isApiKey?: boolean }) {
    const order = await this.subscriptionService.getOrderByCode(orderCode);
    if (!order) {
      throw new NotFoundException(`Không tìm thấy đơn hàng với mã: ${orderCode}`);
    }

    if (currentUser) {
      const isOwner = Number(order.userId) === Number(currentUser.id);
      const isAdmin = isAdminUser(currentUser);
      if (!isOwner && !isAdmin) {
        throw new ForbiddenException('Bạn không có quyền truy cập thông tin hóa đơn đơn hàng của người dùng khác.');
      }
    }

    const plan = await this.subscriptionService.getPlanByCode(order.planCode);

    return {
      orderCode: order.orderCode,
      planCode: order.planCode,
      planName: order.planName,
      amount: Number(order.amount || 0),
      tokensGranted: Number(order.tokensGranted || 0),
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      userEmail: order.userEmail,
      createdAt: order.createdAt,
      planFeatures: plan?.features || [],
    };
  }
}

