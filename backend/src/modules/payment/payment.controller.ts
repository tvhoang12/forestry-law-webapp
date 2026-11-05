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
    const clientOrigin = dto.clientOrigin || req.headers?.origin || req.headers?.referer;
    return this.paymentService.createCheckout(userId, dto.planCode, clientOrigin);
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

  @Post('simulate')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mô phỏng thanh toán thành công (Sandbox/Test Mode)',
    description: 'Kích hoạt hoàn tất đơn hàng và cộng token trong môi trường thử nghiệm.',
  })
  @ApiResponse({ status: 200, description: 'Mô phỏng thanh toán thành công' })
  async simulate(@Body('orderCode') orderCode: string) {
    if (!orderCode) {
      throw new BadRequestException('Mã đơn hàng (orderCode) không được để trống.');
    }
    return this.paymentService.simulatePaymentSuccess(orderCode);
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
    summary: 'Nhận Webhook thông báo thanh toán từ SePay PG',
    description:
      'Xác thực chữ ký HMAC-SHA256 với whsec_..., chống replay attack và tự động kích hoạt gói cước.',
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
  @ApiResponse({ status: 401, description: 'Chữ ký số không hợp lệ' })
  async handleSepayWebhook(
    @Req() req: any,
    @Headers('x-sepay-signature') signature?: string,
    @Headers('x-sepay-timestamp') timestamp?: string,
  ) {
    const rawBody = req.rawBody || JSON.stringify(req.body);
    return this.paymentService.processWebhook(rawBody, signature, timestamp);
  }
}

