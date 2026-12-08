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
import { codedHttpError } from '../subscription/coded-http-error';
import { isAdminUser } from '../../common/utils/admin.util';
import { readRequiredEnv, stripTrailingSlash } from '../../common/utils/env.util';

/** Biến môi trường bắt buộc để tạo phiên thanh toán. Không có giá trị mặc định nào trong mã. */
const SEPAY_CHECKOUT_ENV = [
  'SEPAY_ENV',
  'SEPAY_MERCHANT_ID',
  'SEPAY_SECRET_KEY',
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
      frontendUrl: stripTrailingSlash(values.FRONTEND_URL),
    };
  }

  /**
   * Secret xác thực IPN SePay (giá trị X-Secret-Key đặt ở cấu hình IPN, kiểu SECRET_KEY).
   * Thiếu thì ném lỗi, không dùng secret viết cứng.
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

    // Chỉ gói trả phí mới có phiên thanh toán; gói Free được cấp sẵn cho mọi tài khoản.
    if (plan.price <= 0) {
      throw codedHttpError(
        BadRequestException,
        'PLAN_NOT_PURCHASABLE',
        `Gói ${plan.name} không phải gói trả phí nên không cần thanh toán.`,
      );
    }

    // Gói trả phí đang còn chu kỳ thì chỉ được mua gói cao hơn.
    const currentSub = await this.subscriptionService.getUserSubscription(userId);
    this.subscriptionService.validateSubscriptionRequest(currentSub, plan.code);

    // Đọc cấu hình trước khi tạo đơn, để thiếu cấu hình thì không sinh đơn pending mồ côi.
    const { env, merchantId, secretKey, frontendUrl } = this.getCheckoutConfig();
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

      // Cố định payment_method là 'BANK_TRANSFER': người dùng quét VietQR trên trang của cổng SePay.
      // Frontend gửi các trường đã ký này tới checkoutUrl (form POST); không hiển thị QR chuyển khoản
      // thẳng vào tài khoản, vì chỉ giao dịch trên cổng mới được dùng để kích hoạt đơn.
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

      return {
        orderCode,
        planName: plan.name,
        amount: plan.price,
        tokensGranted: Number(plan.tokenQuota || 0),
        checkoutUrl,
        checkoutFormfields,
      };
    } catch (err: any) {
      this.logger.error(`Lỗi khi tạo checkout với SePay SDK: ${err.message}`);
      throw new InternalServerErrorException(
        `Không thể khởi tạo cổng thanh toán SePay. Vui lòng kiểm tra SEPAY_MERCHANT_ID và SEPAY_SECRET_KEY trong file .env. Chi tiết: ${err.message}`,
      );
    }
  }

  /**
   * So sánh X-Secret-Key với SEPAY_WEBHOOK_SECRET trong thời gian hằng. Băm SHA-256 cả hai trước khi
   * so để độ dài header gửi lên không làm lộ độ dài secret.
   */
  private secretKeyMatches(received: string | undefined, expected: string): boolean {
    if (typeof received !== 'string' || received.length === 0) return false;
    const receivedHash = crypto.createHash('sha256').update(received, 'utf8').digest();
    const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
    return crypto.timingSafeEqual(receivedHash, expectedHash);
  }

  /** Mã đơn và mã giao dịch bắt buộc của IPN ORDER_PAID / TRANSACTION_VOID; thiếu thì 400. */
  private readOrderAndTransaction(payload: any, notificationType: string): { orderCode: string; transactionId: string } {
    const orderCode = payload?.order?.order_invoice_number;
    const transactionId = payload?.transaction?.transaction_id;
    if (typeof orderCode !== 'string' || !orderCode.trim()) {
      throw codedHttpError(BadRequestException, 'SEPAY_IPN_INVALID', `IPN ${notificationType} thiếu order.order_invoice_number.`);
    }
    if (
      (typeof transactionId !== 'string' && typeof transactionId !== 'number') ||
      String(transactionId).trim() === ''
    ) {
      throw codedHttpError(BadRequestException, 'SEPAY_IPN_INVALID', `IPN ${notificationType} thiếu transaction.transaction_id.`);
    }
    return { orderCode: orderCode.trim(), transactionId: String(transactionId).trim() };
  }

  /**
   * Xử lý IPN của cổng thanh toán SePay (kiểu xác thực SECRET_KEY: header X-Secret-Key).
   *
   * - Thiếu SEPAY_WEBHOOK_SECRET trên máy chủ: 503 CONFIG_MISSING. Thiếu/sai X-Secret-Key: 401
   *   SEPAY_IPN_UNAUTHORIZED, không đọc payload.
   * - ORDER_PAID: kích hoạt đơn (completePaidOrder). TRANSACTION_VOID: ghi nhận hủy giao dịch
   *   (recordVoidedTransaction). Loại khác: nhận (200) nhưng không xử lý.
   * - Thông báo hợp lệ đã xác thực luôn được trả 200, kể cả khi SePay gửi lại.
   */
  async processWebhook(payload: unknown, secretKeyHeader?: string) {
    const webhookSecret = this.getWebhookSecret();

    if (!this.secretKeyMatches(secretKeyHeader, webhookSecret)) {
      this.logger.warn('IPN SePay bị từ chối: thiếu hoặc sai header X-Secret-Key.');
      throw codedHttpError(UnauthorizedException, 'SEPAY_IPN_UNAUTHORIZED', 'X-Secret-Key không hợp lệ hoặc bị thiếu.');
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw codedHttpError(
        BadRequestException,
        'SEPAY_IPN_INVALID',
        'Body IPN SePay phải là một JSON object (Content-Type: application/json).',
      );
    }
    const body = payload as Record<string, any>;

    // Chỉ IPN của cổng thanh toán SePay được xử lý. Mỗi lần tạo checkout là một đơn
    // (order.order_invoice_number); mỗi lần thanh toán trên cổng có mã giao dịch riêng
    // transaction.transaction_id. Webhook giao dịch ngân hàng (payload.code, payload.content do người
    // chuyển tự gõ) không được dùng.
    const notificationType = body.notification_type;

    if (notificationType === 'ORDER_PAID') {
      const { orderCode, transactionId } = this.readOrderAndTransaction(body, notificationType);
      this.logger.log(`Nhận IPN SePay ORDER_PAID: đơn ${orderCode}, giao dịch ${transactionId}.`);

      // Kích hoạt đơn: đối chiếu số tiền, loại tiền và cập nhật trong một giao dịch.
      const result = await this.subscriptionService.completePaidOrder(orderCode, {
        transactionId,
        paidAmount: body.order?.order_amount,
        currency: body.order?.order_currency,
      });
      return { success: true, message: result.message };
    }

    if (notificationType === 'TRANSACTION_VOID') {
      const { orderCode, transactionId } = this.readOrderAndTransaction(body, notificationType);
      this.logger.warn(`Nhận IPN SePay TRANSACTION_VOID: đơn ${orderCode}, giao dịch ${transactionId}.`);
      const result = await this.subscriptionService.recordVoidedTransaction(orderCode, transactionId);
      return { success: true, message: result.message };
    }

    // Trả 200 để SePay ghi nhận đã nhận; loại thông báo khác không đổi đơn.
    const orderCode = body.order?.order_invoice_number;
    this.logger.warn(
      `Bỏ qua thông báo SePay loại '${notificationType ?? '(không có)'}' (đơn ${orderCode ?? '(không rõ)'}): ` +
        'chỉ xử lý ORDER_PAID và TRANSACTION_VOID của cổng thanh toán.',
    );
    return { success: true, message: `Ignored notification type ${notificationType ?? '(none)'}` };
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

