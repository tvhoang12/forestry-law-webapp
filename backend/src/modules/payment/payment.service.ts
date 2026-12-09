import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { SubscriptionService } from '../subscription/subscription.service';
import { codedHttpError } from '../subscription/coded-http-error';
import { isAdminUser } from '../../common/utils/admin.util';
import { readRequiredEnv } from '../../common/utils/env.util';

/** Biến môi trường bắt buộc để sinh mã VietQR của tài khoản thu hộ SePay */
const SEPAY_CHECKOUT_ENV = [
  'SEPAY_BANK_ACCOUNT',
  'SEPAY_BANK_NAME',
] as const;

/** Biến môi trường bắt buộc để xác thực webhook SePay */
const SEPAY_WEBHOOK_ENV = ['SEPAY_WEBHOOK_SECRET'] as const;

/** Ảnh VietQR dựng sẵn của SePay; nội dung chuyển khoản là mã đơn nên webhook tách được 'code'. */
const SEPAY_QR_IMAGE_URL = 'https://qr.sepay.vn/img';

/** Thời gian người dùng còn quét mã trước khi đơn coi như quá hạn (khớp bộ đếm ở PaymentModal) */
const CHECKOUT_EXPIRES_SECONDS = 900;

/** Chữ ký HMAC chỉ được nhận trong khoảng này so với đồng hồ máy chủ, để chặn phát lại */
const IPN_SIGNATURE_MAX_SKEW_SECONDS = 300;

/** Các header xác thực mà SePay có thể gửi kèm IPN, tùy kiểu đã chọn trên dashboard */
export interface SepayIpnAuthHeaders {
  /** X-Secret-Key: kiểu xác thực SECRET_KEY / API Key */
  secretKey?: string;
  /** X-SePay-Signature: 'sha256=<hex>' của kiểu xác thực HMAC-SHA256 */
  signature?: string;
  /** X-SePay-Timestamp: số giây Unix đã được đưa vào chuỗi ký */
  timestamp?: string;
}

@Injectable()
export class PaymentService implements OnModuleInit {
  private readonly logger = new Logger(PaymentService.name);

  constructor(private readonly subscriptionService: SubscriptionService) { }

  /** Báo ngay khi khởi động nếu thiếu cấu hình SePay */
  onModuleInit() {
    for (const check of [() => this.getCheckoutConfig(), () => this.getWebhookSecret()]) {
      try {
        check();
      } catch (err: any) {
        this.logger.error(err.message);
      }
    }
  }

  /** Tài khoản thu hộ SePay dùng để dựng mã VietQR */
  private getCheckoutConfig() {
    const values = readRequiredEnv(SEPAY_CHECKOUT_ENV, 'Mã VietQR SePay');
    // Tài khoản thu hộ SePay có thể là số tài khoản thật hoặc tài khoản ảo (VA) có cả chữ,
    // ví dụ '96247ABC', nên chỉ chặn ký tự lạ chứ không bắt buộc toàn chữ số.
    const bankAccount = values.SEPAY_BANK_ACCOUNT;
    if (!/^[A-Za-z0-9]{4,32}$/.test(bankAccount)) {
      throw new ServiceUnavailableException(
        `SEPAY_BANK_ACCOUNT phải gồm 4-32 ký tự chữ hoặc số (đang là '${bankAccount}').`,
      );
    }
    const bankName = values.SEPAY_BANK_NAME;
    if (!/^[A-Za-z0-9]{2,32}$/.test(bankName)) {
      throw new ServiceUnavailableException(
        `SEPAY_BANK_NAME phải là mã ngân hàng SePay dạng chữ và số, ví dụ 'ACB', 'VPBank' (đang là '${bankName}').`,
      );
    }
    return {
      bankAccount,
      bankName,
      // SEPAY_ACCOUNT_NAME là tên cũ dùng trong các script chẩn đoán; nhận cả hai cho khỏi lệch.
      accountHolder:
        process.env.SEPAY_ACCOUNT_HOLDER?.trim() || process.env.SEPAY_ACCOUNT_NAME?.trim() || '',
    };
  }

  /** Secret xác thực IPN SePay (giá trị X-Secret-Key đặt ở cấu hình IPN, kiểu SECRET_KEY) */
  private getWebhookSecret(): string {
    return readRequiredEnv(SEPAY_WEBHOOK_ENV, 'Webhook SePay').SEPAY_WEBHOOK_SECRET;
  }

  /** Ảnh VietQR của SePay: quét là điền sẵn số tài khoản, số tiền và mã đơn làm nội dung */
  private buildQrCodeUrl(bankAccount: string, bankName: string, amount: number, orderCode: string): string {
    const params = new URLSearchParams({
      acc: bankAccount,
      bank: bankName,
      amount: String(amount),
      des: orderCode,
    });
    return `${SEPAY_QR_IMAGE_URL}?${params.toString()}`;
  }

  /** Tạo đơn chờ thanh toán và mã VietQR để người dùng quét ngay trên trang (phương thức duy nhất: chuyển khoản) */
  async createCheckout(userId: number, planCode: string, _clientOrigin?: string) {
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

    const currentSub = await this.subscriptionService.getUserSubscription(userId);
    this.subscriptionService.validateSubscriptionRequest(currentSub, plan.code);

    const { bankAccount, bankName, accountHolder } = this.getCheckoutConfig();

    const { orderCode } = await this.subscriptionService.createPendingOrder(
      userId,
      plan.code,
      'sepay_bank_transfer',
    );

    const amount = Math.round(Number(plan.price));
    const qrCodeUrl = this.buildQrCodeUrl(bankAccount, bankName, amount, orderCode);

    this.logger.log(`Tạo mã VietQR SePay cho đơn ${orderCode} (UserId: ${userId}, Plan: ${plan.code}, ${amount} VND)`);

    return {
      orderCode,
      planName: plan.name,
      amount: plan.price,
      tokensGranted: Number(plan.tokenQuota || 0),
      qrCodeUrl,
      bankInfo: {
        accountNumber: bankAccount,
        bankName,
        accountHolder,
        transferContent: orderCode,
        amount,
      },
      expiresInSeconds: CHECKOUT_EXPIRES_SECONDS,
    };
  }

  /** So sánh X-Secret-Key với SEPAY_WEBHOOK_SECRET trong thời gian hằng */
  private secretKeyMatches(received: string | undefined, expected: string): boolean {
    if (typeof received !== 'string' || received.length === 0) return false;
    const receivedHash = crypto.createHash('sha256').update(received, 'utf8').digest();
    const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
    return crypto.timingSafeEqual(receivedHash, expectedHash);
  }

  /** Chữ ký HMAC-SHA256 của SePay: ký trên "{timestamp}.{raw_body}" bằng SEPAY_WEBHOOK_SECRET */
  private signatureMatches(rawBody: Buffer | undefined, signatureHeader: string, timestampHeader: string | undefined, secret: string): boolean {
    const timestamp = Number((timestampHeader ?? '').trim());
    if (!Number.isInteger(timestamp) || timestamp <= 0) {
      this.logger.warn('IPN SePay bị từ chối: X-SePay-Timestamp thiếu hoặc không phải số giây Unix.');
      return false;
    }
    const skew = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
    if (skew > IPN_SIGNATURE_MAX_SKEW_SECONDS) {
      this.logger.warn(
        `IPN SePay bị từ chối: X-SePay-Timestamp lệch ${skew}s so với máy chủ ` +
          `(cho phép ${IPN_SIGNATURE_MAX_SKEW_SECONDS}s). Kiểm tra đồng hồ hệ thống.`,
      );
      return false;
    }
    if (!rawBody || rawBody.length === 0) {
      this.logger.error(
        'IPN SePay bị từ chối: không lấy được body thô để kiểm chữ ký. ' +
          'Kiểm tra lại bộ giữ rawBody cho các đường dẫn /hooks trong main.ts.',
      );
      return false;
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${rawBody.toString('utf8')}`, 'utf8')
      .digest('hex');
    const received = signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase();
    if (received.length !== expected.length) {
      this.logger.warn('IPN SePay bị từ chối: X-SePay-Signature sai độ dài so với chữ ký SHA-256.');
      return false;
    }
    return crypto.timingSafeEqual(Buffer.from(received, 'utf8'), Buffer.from(expected, 'utf8'));
  }

  /**
   * Xác thực một IPN SePay. Hỗ trợ hai kiểu cấu hình trên dashboard SePay:
   * - HMAC-SHA256: header X-SePay-Signature + X-SePay-Timestamp (ưu tiên nếu có chữ ký).
   * - SECRET_KEY / API Key: header X-Secret-Key.
   * Cả hai đều so với SEPAY_WEBHOOK_SECRET và đều so sánh trong thời gian hằng.
   */
  private authenticateIpn(headers: SepayIpnAuthHeaders, rawBody: Buffer | undefined, secret: string): void {
    const signature = headers.signature?.trim();
    const authenticated = signature
      ? this.signatureMatches(rawBody, signature, headers.timestamp, secret)
      : this.secretKeyMatches(headers.secretKey, secret);

    if (!authenticated) {
      if (!signature) {
        this.logger.warn('IPN SePay bị từ chối: thiếu hoặc sai header X-Secret-Key (và không có X-SePay-Signature).');
      }
      throw codedHttpError(
        UnauthorizedException,
        'SEPAY_IPN_UNAUTHORIZED',
        signature
          ? 'Chữ ký X-SePay-Signature không hợp lệ.'
          : 'X-Secret-Key không hợp lệ hoặc bị thiếu.',
      );
    }
  }

  /** Mã đơn nằm trong nội dung chuyển khoản khi SePay chưa tách được trường 'code' */
  private orderCodeFromContent(content: unknown): string {
    if (typeof content !== 'string' || !content.trim()) return '';
    const prefix = process.env.SEPAY_ORDER_PREFIX?.trim();
    if (!prefix || !/^[A-Za-z0-9]+$/.test(prefix)) return '';
    // createPendingOrder sinh mã dạng <prefix><6 số thời gian><8 số ngày> = tiền tố + 14 chữ số.
    const match = content.match(new RegExp(`${prefix}\\d{14}`, 'i'));
    return match ? match[0].toUpperCase() : '';
  }

  /** Mã đơn và mã giao dịch bắt buộc của IPN ORDER_PAID / TRANSACTION_VOID; thiếu thì 400 */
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
   * Xử lý thông báo thanh toán của SePay. Nhận hai dạng body:
   * - Webhook "Tiền vào" của tài khoản thu hộ: có transferAmount, code / content (dạng đang dùng).
   * - IPN của cổng thanh toán (PG): có notification_type = ORDER_PAID / TRANSACTION_VOID.
   */
  async processWebhook(payload: unknown, headers: SepayIpnAuthHeaders, rawBody?: Buffer) {
    const webhookSecret = this.getWebhookSecret();
    this.authenticateIpn(headers, rawBody, webhookSecret);

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw codedHttpError(
        BadRequestException,
        'SEPAY_IPN_INVALID',
        'Body IPN SePay phải là một JSON object (Content-Type: application/json).',
      );
    }
    const body = payload as Record<string, any>;

    if (body.notification_type === undefined && body.transferAmount !== undefined) {
      return this.processBankTransferNotification(body);
    }

    const notificationType = body.notification_type;

    if (notificationType === 'ORDER_PAID') {
      const { orderCode, transactionId } = this.readOrderAndTransaction(body, notificationType);
      this.logger.log(`Nhận IPN SePay ORDER_PAID: đơn ${orderCode}, giao dịch ${transactionId}.`);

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

    const orderCode = body.order?.order_invoice_number;
    this.logger.warn(
      `Bỏ qua thông báo SePay loại '${notificationType ?? '(không có)'}' (đơn ${orderCode ?? '(không rõ)'}): ` +
        'chỉ xử lý ORDER_PAID và TRANSACTION_VOID của cổng thanh toán.',
    );
    return { success: true, message: `Ignored notification type ${notificationType ?? '(none)'}` };
  }

  /**
   * Webhook "Tiền vào" của tài khoản thu hộ SePay: nội dung chuyển khoản là mã đơn, nên
   * trường 'code' do SePay tách ra chính là orderCode. Số tiền của loại webhook này luôn là VND.
   */
  private async processBankTransferNotification(body: Record<string, any>) {
    const transferType = String(body.transferType ?? '').trim().toLowerCase();
    if (transferType && transferType !== 'in') {
      this.logger.log(`Bỏ qua webhook SePay transferType='${transferType}' (chỉ xử lý giao dịch tiền vào).`);
      return { success: true, message: `Ignored transferType ${transferType}` };
    }

    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const orderCode = code || this.orderCodeFromContent(body.content);
    if (!orderCode) {
      // Không trả lỗi: SePay sẽ gửi lại mãi mà vẫn không có mã đơn. Ghi log để quản trị viên
      // kiểm tra lại mục Cấu hình > Mã thanh toán trên SePay (tiền tố phải khớp SEPAY_ORDER_PREFIX).
      this.logger.error(
        `Webhook SePay không có mã thanh toán: code='${String(body.code ?? '')}', ` +
          `content='${String(body.content ?? '')}'. Kiểm tra tiền tố mã thanh toán trên SePay ` +
          `(SEPAY_ORDER_PREFIX='${process.env.SEPAY_ORDER_PREFIX ?? ''}'). Giao dịch chưa khớp được đơn nào.`,
      );
      return { success: true, message: 'Ignored: no payment code in transfer content' };
    }

    const transactionId = String(body.id ?? body.referenceCode ?? '').trim();
    if (!transactionId) {
      throw codedHttpError(
        BadRequestException,
        'SEPAY_IPN_INVALID',
        'Webhook SePay thiếu cả id và referenceCode nên không xác định được mã giao dịch.',
      );
    }

    this.logger.log(
      `Nhận webhook SePay tiền vào: đơn ${orderCode}, giao dịch ${transactionId}, ` +
        `số tiền ${String(body.transferAmount)}.`,
    );

    const existing = await this.subscriptionService.getOrderByCode(orderCode);
    if (!existing) {
      // Tiền đã vào nhưng mã đơn không có trong hệ thống: gửi lại cũng không sửa được,
      // nên nhận 200 và ghi log mức error để đối soát thủ công.
      this.logger.error(
        `Webhook SePay báo giao dịch ${transactionId} với mã đơn '${orderCode}' không tồn tại trong hệ thống. ` +
          'Cần đối soát thủ công.',
      );
      return { success: true, message: `Ignored: order ${orderCode} not found` };
    }

    const result = await this.subscriptionService.completePaidOrder(orderCode, {
      transactionId,
      paidAmount: body.transferAmount,
      currency: 'VND',
    });
    return { success: true, message: result.message };
  }

  /** Lấy chi tiết đơn hàng (Bill thanh toán) để hiển thị cho người dùng Chặn IDOR: Chỉ chủ đơn hàng hoặc Admin mới có quyền xem */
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

