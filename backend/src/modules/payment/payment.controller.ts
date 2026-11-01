import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Req,
  Headers,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { PaymentService } from './payment.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { UserAuthGuard } from '../../common/guards/user-auth.guard';

@ApiTags('Payment (SePay PG)')
@Controller()
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  /**
   * Tạo phiên thanh toán cho gói cước (VietQR SePay)
   */
  @Post('payment/checkout')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Tạo phiên thanh toán SePay PG (VietQR) cho gói cước',
    description: 'Tạo đơn hàng trạng thái pending và sinh các trường form cùng URL cổng thanh toán SePay.',
  })
  @ApiResponse({ status: 201, description: 'Khởi tạo form thanh toán thành công' })
  async createCheckout(@Body() dto: CreateCheckoutDto, @Req() req: any) {
    const userId = req.user?.id || 1;
    return this.paymentService.createCheckout(userId, dto.planCode);
  }

  /**
   * Webhook IPN nhận kết quả thanh toán từ SePay
   * Đường dẫn: POST /hooks/sepay-payment (không có tiền tố /api do nằm trong exclude)
   */
  @Post('hooks/sepay-payment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Webhook SePay nhận thông báo thanh toán thành công',
    description: 'Xác thực chữ ký số HMAC-SHA256, đối soát đơn hàng, cộng token và gửi email hóa đơn.',
  })
  async handleWebhook(
    @Headers() headers: Record<string, any>,
    @Req() req: any,
    @Body() payload: any,
  ) {
    const rawBody = req.rawBody || JSON.stringify(payload);
    return this.paymentService.handleWebhook(headers, rawBody, payload);
  }

  /**
   * Lấy chi tiết hóa đơn (Bill) theo mã đơn hàng
   */
  @Get('payment/order/:orderCode')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Xem chi tiết hóa đơn thanh toán',
    description: 'Lấy thông tin đơn hàng, số tiền, token được cấp và trạng thái để hiển thị Bill thanh toán.',
  })
  async getOrderDetails(@Param('orderCode') orderCode: string, @Req() req: any) {
    const userId = req.user?.id || 1;
    const order = await this.paymentService.getOrderByCode(orderCode, userId);
    return {
      message: 'Thông tin hóa đơn thanh toán',
      order,
    };
  }

  /**
   * Mô phỏng thanh toán SePay thành công (Chỉ dùng trong Sandbox / Test)
   */
  @Post('payment/simulate-success/:orderCode')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mô phỏng thanh toán thành công (Chế độ Sandbox / Thử nghiệm)',
    description: 'Kích hoạt ngay đơn hàng pending để kiểm tra phản hồi tức thì của popup thanh toán.',
  })
  async simulateSuccess(@Param('orderCode') orderCode: string) {
    return this.paymentService.activateOrderAndGrantTokens(
      orderCode,
      'Mô phỏng thanh toán SePay thành công (Sandbox Mode)',
    );
  }
}

