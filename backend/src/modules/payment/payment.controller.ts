import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Headers,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiHeader,
} from '@nestjs/swagger';
import type { RawBodyRequest } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { UserAuthGuard } from '../../common/guards/user-auth.guard';

@ApiTags('Payment & SePay PG')
@Controller('payment')
export class PaymentController {
  private readonly logger = new Logger(PaymentController.name);

  constructor(private readonly paymentService: PaymentService) { }

  @Post('checkout')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Tạo đơn chờ thanh toán và mã VietQR SePay cho gói cước AI',
    description:
      'Tạo đơn hàng trạng thái pending rồi trả về qrCodeUrl (ảnh VietQR của SePay, nội dung chuyển khoản là mã đơn) ' +
      'cùng bankInfo để hiển thị ngay trên trang. Gói được kích hoạt khi webhook SePay báo tiền vào đúng mã đơn đó.',
  })
  @ApiResponse({ status: 201, description: 'Đã tạo đơn chờ thanh toán và mã VietQR' })
  @ApiResponse({ status: 400, description: 'Gói không tồn tại, gói miễn phí, mua trùng gói hoặc hạ cấp khi còn chu kỳ' })
  async checkout(@Body() dto: CreateCheckoutDto, @Req() req: any) {
    if (!req.user?.id) {
      throw new UnauthorizedException('Yêu cầu đăng nhập để khởi tạo thanh toán.');
    }
    const userId = Number(req.user.id);
    return this.paymentService.createCheckout(userId, dto.planCode, dto.clientOrigin);
  }

  @Get('order/:orderCode')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lấy thông tin chi tiết đơn hàng (Bill thanh toán)',
    description: 'Trả về thông tin hóa đơn, trạng thái thanh toán và số token nhận được.',
  })
  @ApiParam({ name: 'orderCode', description: 'Mã đơn hàng (ví dụ: ORD-171890123-1)' })
  @ApiResponse({ status: 200, description: 'Thông tin hóa đơn đơn hàng' })
  @ApiResponse({ status: 403, description: 'Không có quyền truy cập đơn hàng này' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy đơn hàng' })
  async getOrder(@Param('orderCode') orderCode: string, @Req() req: any) {
    return this.paymentService.getOrderDetails(orderCode, req.user);
  }
}

@ApiTags('Payment Webhooks')
@Controller('hooks')
export class SepayWebhookController {
  constructor(private readonly paymentService: PaymentService) { }

  @Post('sepay-payment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Nhận thông báo thanh toán từ SePay (webhook tiền vào hoặc IPN cổng thanh toán)',
    description:
      'Xác thực bằng một trong hai kiểu đã cấu hình trên SePay, cả hai đều so với SEPAY_WEBHOOK_SECRET trong ' +
      'thời gian hằng: HMAC-SHA256 (X-SePay-Signature = sha256=<hex> của "{timestamp}.{raw_body}" kèm ' +
      'X-SePay-Timestamp, lệch quá 300 giây thì từ chối) hoặc SECRET_KEY / API Key (X-Secret-Key). ' +
      'Có chữ ký thì kiểm chữ ký, không có thì kiểm X-Secret-Key.\n\n' +
      'Body dạng webhook "Tiền vào" (có transferAmount): trường code do SePay tách từ nội dung chuyển khoản ' +
      'chính là mã đơn; code rỗng thì tìm mã đơn trong content theo SEPAY_ORDER_PREFIX. Số tiền phải khớp đơn. ' +
      'transferType khác "in", không có mã thanh toán, hoặc mã đơn không tồn tại đều được nhận (200) và ghi log ' +
      'để đối soát, vì gửi lại cũng không khắc phục được.\n\n' +
      'Body dạng IPN cổng thanh toán (có notification_type): ORDER_PAID kích hoạt đơn ' +
      '(order.order_invoice_number, transaction.transaction_id). TRANSACTION_VOID: đơn đang chờ thì chuyển ' +
      'sang cancelled; đơn đã kích hoạt bằng chính giao dịch đó thì chuyển sang voided, ghi chú và ghi log lỗi. ' +
      'Loại thông báo khác được nhận (200) nhưng không xử lý.',
  })
  @ApiHeader({
    name: 'X-SePay-Signature',
    description: 'Chữ ký HMAC-SHA256 dạng sha256=<hex> của "{timestamp}.{raw_body}"; dùng khi webhook đặt kiểu HMAC-SHA256',
    required: false,
  })
  @ApiHeader({
    name: 'X-SePay-Timestamp',
    description: 'Số giây Unix đã đưa vào chuỗi ký; bắt buộc khi có X-SePay-Signature',
    required: false,
  })
  @ApiHeader({
    name: 'X-Secret-Key',
    description: 'Secret key của kiểu xác thực SECRET_KEY / API Key; phải trùng SEPAY_WEBHOOK_SECRET',
    required: false,
  })
  @ApiResponse({ status: 200, description: 'Thông báo đã được nhận và xử lý (kể cả gửi lại, loại thông báo không dùng)' })
  @ApiResponse({ status: 400, description: 'SEPAY_IPN_INVALID: body không phải JSON object hoặc thiếu mã đơn / mã giao dịch / số tiền' })
  @ApiResponse({ status: 401, description: 'SEPAY_IPN_UNAUTHORIZED: thiếu hoặc sai X-Secret-Key, hoặc X-SePay-Signature không hợp lệ' })
  @ApiResponse({ status: 404, description: 'ORDER_NOT_FOUND: đơn hàng không tồn tại' })
  @ApiResponse({
    status: 409,
    description:
      'PAYMENT_AMOUNT_MISMATCH (số tiền/loại tiền không khớp), ORDER_NOT_PAYABLE (đơn không còn chờ thanh toán), ' +
      'SEPAY_TRANSACTION_DUPLICATE (mã giao dịch đã gắn với đơn khác); đơn không được kích hoạt',
  })
  @ApiResponse({ status: 503, description: 'CONFIG_MISSING: máy chủ chưa đặt SEPAY_WEBHOOK_SECRET' })
  async handleSepayWebhook(
    @Body() payload: unknown,
    @Req() req: RawBodyRequest<any>,
    @Headers('x-secret-key') secretKey?: string,
    @Headers('x-sepay-signature') signature?: string,
    @Headers('x-sepay-timestamp') timestamp?: string,
  ) {
    return this.paymentService.processWebhook(
      payload,
      { secretKey, signature, timestamp },
      (req as any)?.rawBody,
    );
  }
}

