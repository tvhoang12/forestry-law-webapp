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
    summary: 'Tạo phiên thanh toán SePay PG cho gói cước AI',
    description:
      'Tạo đơn hàng trạng thái pending và sinh các trường form (payment_method: BANK_TRANSFER) để chuyển hướng sang cổng thanh toán SePay hiển thị VietQR.',
  })
  @ApiResponse({ status: 201, description: 'Khởi tạo form thanh toán thành công' })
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
    summary: 'Nhận IPN thông báo thanh toán từ cổng thanh toán SePay (PG)',
    description:
      'Xác thực header X-Secret-Key (kiểu xác thực SECRET_KEY của IPN SePay), so sánh thời gian hằng với ' +
      'SEPAY_WEBHOOK_SECRET. notification_type = ORDER_PAID kích hoạt đơn (order.order_invoice_number, ' +
      'transaction.transaction_id); số tiền và loại tiền phải khớp đơn. TRANSACTION_VOID: đơn đang chờ thì ' +
      'chuyển sang cancelled; đơn đã kích hoạt bằng chính giao dịch đó thì chuyển sang voided, ghi chú và ' +
      'ghi log lỗi để quản trị viên xử lý gói đã kích hoạt. Loại thông báo khác được nhận (200) nhưng không xử lý.',
  })
  @ApiHeader({
    name: 'X-Secret-Key',
    description: 'Secret key đặt ở cấu hình IPN của SePay (kiểu xác thực SECRET_KEY); phải trùng SEPAY_WEBHOOK_SECRET',
    required: true,
  })
  @ApiResponse({ status: 200, description: 'Thông báo đã được nhận và xử lý (kể cả gửi lại, loại thông báo không dùng)' })
  @ApiResponse({ status: 400, description: 'SEPAY_IPN_INVALID: body không phải JSON object hoặc thiếu mã đơn / mã giao dịch / số tiền' })
  @ApiResponse({ status: 401, description: 'SEPAY_IPN_UNAUTHORIZED: thiếu hoặc sai X-Secret-Key' })
  @ApiResponse({ status: 404, description: 'ORDER_NOT_FOUND: đơn hàng không tồn tại' })
  @ApiResponse({
    status: 409,
    description:
      'PAYMENT_AMOUNT_MISMATCH (số tiền/loại tiền không khớp), ORDER_NOT_PAYABLE (đơn không còn chờ thanh toán), ' +
      'SEPAY_TRANSACTION_DUPLICATE (mã giao dịch đã gắn với đơn khác); đơn không được kích hoạt',
  })
  @ApiResponse({ status: 503, description: 'CONFIG_MISSING: máy chủ chưa đặt SEPAY_WEBHOOK_SECRET' })
  async handleSepayWebhook(@Body() payload: unknown, @Headers('x-secret-key') secretKey?: string) {
    return this.paymentService.processWebhook(payload, secretKey);
  }
}

