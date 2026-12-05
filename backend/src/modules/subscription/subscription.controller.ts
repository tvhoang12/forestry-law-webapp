import { Controller, Get, Post, Body, Req, UseGuards, UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { SubscriptionService } from './subscription.service';
import { UpgradeSubscriptionDto } from './dto/upgrade-subscription.dto';
import { UserAuthGuard } from '../../common/guards/user-auth.guard';
import { AdminAuthGuard } from '../../common/guards/admin-auth.guard';
import { sql, poolPromise } from '../../core/database/database.provider';
import { isAdminUser } from '../../common/utils/admin.util';

@ApiTags('Subscription & Tokens')
@Controller('subscription')
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @Get('plans')
  @ApiOperation({
    summary: 'Danh sách các gói cước AI (Plus, Pro, Max) lưu từ Database',
    description: 'Trả về bảng cấu hình các gói cước bao gồm hạn mức token, minTokenAsk và quyền đề xuất xét duyệt.',
  })
  @ApiResponse({ status: 200, description: 'Danh sách các gói cước' })
  async getPlans() {
    const plans = await this.subscriptionService.getPlans();
    return {
      message: 'Danh sách các gói cước AI',
      plans,
    };
  }

  @Get('my-plan')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Thông tin gói cước và số dư token của tôi',
    description: 'Kiểm tra gói cước hiện tại, số token còn lại, minTokenAsk, quyền đề xuất tin tức/tài liệu.',
  })
  @ApiResponse({ status: 200, description: 'Thông tin gói cước của người dùng' })
  async getMyPlan(@Req() req: any) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    const isAdmin = isAdminUser(req.user);
    const subscription = await this.subscriptionService.getUserSubscription(userId, isAdmin);
    const orders = await this.subscriptionService.getUserOrders(userId);

    return {
      userId,
      subscription,
      tokenBalance: subscription.tokenBalance,
      totalTokensUsed: subscription.totalTokensUsed,
      minTokenAsk: subscription.minTokenAsk,
      canProposeContent: subscription.canProposeContent,
      recentOrders: orders.slice(0, 5),
      // Backwards-compatible fields for older UI widgets
      usageToday: {
        used: subscription.totalTokensUsed,
        dailyLimit: subscription.isUnlimited ? 'Không giới hạn' : subscription.tokenBalance,
        remaining: subscription.isUnlimited ? 'unlimited' : subscription.tokenBalance,
      },
    };
  }

  @Post('upgrade')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Kích hoạt gói miễn phí (người dùng) hoặc kích hoạt trực tiếp gói trả phí (chỉ quản trị viên)',
    description:
      'Gói giá 0 được kích hoạt ngay. Gói trả phí chỉ quản trị viên được kích hoạt trực tiếp; người dùng khác nhận 402 và phải thanh toán qua POST /api/payment/checkout, gói được kích hoạt khi webhook SePay xác nhận giao dịch.',
  })
  @ApiResponse({ status: 200, description: 'Kích hoạt gói cước thành công' })
  @ApiResponse({ status: 400, description: 'Gói cước không hợp lệ' })
  @ApiResponse({ status: 402, description: 'Gói trả phí: cần thanh toán qua cổng SePay trước khi nâng gói' })
  @ApiResponse({ status: 409, description: 'code SUBSCRIPTION_ALREADY_ACTIVE: đang dùng đúng gói này (kích hoạt lại không cấp thêm token)' })
  async upgrade(@Body() dto: UpgradeSubscriptionDto, @Req() req: any) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    return this.subscriptionService.upgradeSubscription(userId, dto.plan, isAdminUser(req.user));
  }

  @Get('orders')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lịch sử log mua gói cước của người dùng' })
  async getMyOrders(@Req() req: any) {
    if (!req.user?.id) throw new UnauthorizedException('Yêu cầu đăng nhập.');
    const userId = Number(req.user.id);
    const orders = await this.subscriptionService.getUserOrders(userId);
    return {
      message: 'Lịch sử mua gói cước',
      orders,
    };
  }

  @Get('admin/orders')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Toàn bộ log mua gói cước trong hệ thống (Dành cho Admin)' })
  async getAllOrders() {
    const pool = await poolPromise;
    if (!pool) {
      throw new ServiceUnavailableException('Không kết nối được cơ sở dữ liệu MySQL. Vui lòng thử lại sau.');
    }
    const res = await pool.request().query(`
      SELECT o.*, u.username, u.email as userAccountEmail
      FROM \`SubscriptionOrders\` o
      LEFT JOIN \`Users\` u ON o.userId = u.id
      ORDER BY o.createdAt DESC
      LIMIT 100
    `);
    return {
      message: 'Danh sách log mua gói cước hệ thống',
      orders: res.recordset || [],
    };
  }
}
