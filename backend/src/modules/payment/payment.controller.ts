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
  BadRequestException,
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
  @ApiResponse({ status: 400, description: 'Gói cước không hợp lệ' })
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
  private readonly logger = new Logger(SepayWebhookController.name);

  constructor(private readonly paymentService: PaymentService) { }

  @Post('sepay-payment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Nhận IPN thông báo thanh toán từ cổng thanh toán SePay (PG)',
    description:
      'Xác thực chữ ký HMAC-SHA256, chống replay. Chỉ notification_type = ORDER_PAID kích hoạt đơn ' +
      '(order.order_invoice_number, transaction.transaction_id); số tiền và loại tiền phải khớp đơn. ' +
      'Loại thông báo khác được nhận (200) nhưng không kích hoạt.',
  })
  @ApiHeader({
    name: 'X-SePay-Signature',
    description: 'Chữ ký HMAC-SHA256 từ SePay (sha256=...)',
    required: true,
  })
  @ApiHeader({
    name: 'X-SePay-Timestamp',
    description: 'Timestamp Unix từ SePay',
    required: true,
  })
  @ApiResponse({ status: 200, description: 'Xác thực thành công và đã xử lý' })
  @ApiResponse({ status: 400, description: 'Body không phải JSON hoặc IPN ORDER_PAID thiếu mã đơn / mã giao dịch' })
  @ApiResponse({ status: 401, description: 'Chữ ký số không hợp lệ' })
  @ApiResponse({ status: 404, description: 'Đơn hàng không tồn tại' })
  @ApiResponse({ status: 409, description: 'Số tiền hoặc loại tiền không khớp đơn; đơn không được kích hoạt' })
  async handleSepayWebhook(
    @Req() req: any,
    @Headers('x-sepay-signature') signature?: string,
    @Headers('x-sepay-timestamp') timestamp?: string,
  ) {
    // Chữ ký tính trên đúng các byte SePay gửi (main.ts lưu req.rawBody khi body là JSON).
    // Không dựng lại body từ req.body: chuỗi dựng lại có thể khác byte gốc.
    if (!Buffer.isBuffer(req.rawBody) || req.rawBody.length === 0) {
      throw new BadRequestException('Webhook SePay phải gửi body JSON (Content-Type: application/json).');
    }
    return this.paymentService.processWebhook(req.rawBody, signature, timestamp);
  }
}

