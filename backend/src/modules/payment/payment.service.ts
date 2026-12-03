import {
  Injectable,
  Logger,
  BadRequestException,
  UnauthorizedException,
  InternalServerErrorException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { SePayPgClient } from 'sepay-pg-node';
import { SubscriptionService } from '../subscription/subscription.service';
import { isAdminUser } from '../../common/utils/admin.util';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(private readonly subscriptionService: SubscriptionService) { }

  /**
   * Lấy cấu hình SePay từ biến môi trường
   */
  private getSepayConfig() {
    const env = (process.env.SEPAY_ENV || 'sandbox') as 'sandbox' | 'production';
    const merchantId = process.env.SEPAY_MERCHANT_ID || 'SP_TEST_MERCHANT_ID';
    const secretKey = process.env.SEPAY_SECRET_KEY || 'SP_TEST_MERCHANT_SECRET_KEY';
    const webhookSecret = process.env.SEPAY_WEBHOOK_SECRET || 'whsec_LbPXjyPQ8XJdu0lMSTkw7spRviYx9PAY';

    return {
      env,
      merchantId,
      secretKey,
      webhookSecret,
    };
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

    const { env, merchantId, secretKey } = this.getSepayConfig();

    // 1. Tạo đơn hàng pending trong database
    const { orderCode } = await this.subscriptionService.createPendingOrder(
      userId,
      plan.code,
      'sepay_bank_transfer',
    );

    // 2. Xác định URL chuyển hướng sau thanh toán
    const baseUrl =
      clientOrigin ||
      process.env.FRONTEND_URL ||
      'https://forestrylaw.app';

    const successUrl = `${baseUrl.replace(/\/$/, '')}/payment/result?orderCode=${orderCode}&status=success`;
    const errorUrl = `${baseUrl.replace(/\/$/, '')}/payment/result?orderCode=${orderCode}&status=error`;
    const cancelUrl = `${baseUrl.replace(/\/$/, '')}/payment/result?orderCode=${orderCode}&status=cancel`;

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

      const bankName = process.env.SEPAY_BANK_NAME || 'BIDV';
      const bankAccount = process.env.SEPAY_BANK_ACCOUNT || 'SBSEPAY8GFFSS4YDNGC';
      const accountName = process.env.SEPAY_ACCOUNT_NAME || 'CONG TY LUAT LAM NGHIEP';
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
    const { webhookSecret } = this.getSepayConfig();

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
      this.logger.warn(`Chữ ký SePay không hợp lệ. Nhận: ${signatureHeader}, Kỳ vọng: ${expectedSignature}`);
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
    let orderCode =
      payload.order?.order_invoice_number ||
      payload.order_invoice_number ||
      payload.code;

    // Dự phòng: Bóc tách mã đơn hàng từ payload.content nếu SePay gửi nguyên văn nội dung chuyển khoản
    if (!orderCode && payload.content) {
      const prefix = (process.env.SEPAY_ORDER_PREFIX || 'HGHGI').trim();
      const regex = new RegExp(`${prefix}\\w+`, 'i');
      const match = regex.exec(payload.content);
      if (match) {
        orderCode = match[0].toUpperCase();
      }
    }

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

  /**
   * Mô phỏng thanh toán thành công (Sandbox/Test Mode)
   */
  async simulatePaymentSuccess(orderCode: string) {
    return this.subscriptionService.completePaidOrder(orderCode, {
      transactionId: `SIMULATED_${Date.now()}`,
      notes: 'Mô phỏng thanh toán Sandbox thành công qua giao diện người dùng',
    });
  }
}

