import { Controller, Get, Post, Body, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { SubscriptionService } from './subscription.service';
import { UpgradeSubscriptionDto } from './dto/upgrade-subscription.dto';
import { UserAuthGuard } from '../../common/guards/user-auth.guard';

@ApiTags('Subscription & Tokens')
@Controller('subscription')
@UseGuards(UserAuthGuard)
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @Get('plans')
  @ApiOperation({
    summary: 'Danh sách các gói cước AI và giới hạn truy vấn',
    description: 'Trả về bảng thông tin các gói cá nhân (Free, Pro $3/tháng, Premium $8/tháng) và gói doanh nghiệp ($20/tháng, unlimited).',
  })
  @ApiResponse({ status: 200, description: 'Danh sách các gói cước' })
  getPlans() {
    return {
      message: 'Danh sách các gói cước AI',
      plans: Object.values(SubscriptionService.PLANS),
    };
  }

  @Get('my-plan')
  @ApiOperation({
    summary: 'Thông tin gói cước và giới hạn lượt hỏi còn lại của tôi',
    description: 'Kiểm tra gói cước hiện tại, số câu hỏi đã dùng hôm nay và lượt còn lại.',
  })
  @ApiBearerAuth()
  @ApiHeader({ name: 'X-API-Key', required: false, description: 'Optional flapikey-...' })
  @ApiHeader({ name: 'x-user-id', required: false, description: 'Optional User ID for testing' })
  @ApiResponse({ status: 200, description: 'Thông tin gói cước của người dùng' })
  async getMyPlan(@Req() req: any) {
    const userId = req.user?.id || 1;
    const subscription = await this.subscriptionService.getUserSubscription(userId);
    const usedToday = await this.subscriptionService.getTodayUsage(userId);
    const remaining = subscription.dailyQueryLimit === -1 ? 'unlimited' : Math.max(0, subscription.dailyQueryLimit - usedToday);

    return {
      userId,
      subscription,
      usageToday: {
        used: usedToday,
        dailyLimit: subscription.dailyQueryLimit === -1 ? 'Không giới hạn' : subscription.dailyQueryLimit,
        remaining,
      },
    };
  }

  @Post('upgrade')
  @ApiOperation({
    summary: 'Đăng ký hoặc Nâng cấp gói cước AI',
    description: 'Cho phép người dùng nâng cấp lên gói cá nhân (pro $3, premium $8) hoặc doanh nghiệp ($20 unlimited).',
  })
  @ApiBearerAuth()
  @ApiHeader({ name: 'X-API-Key', required: false, description: 'Optional flapikey-...' })
  @ApiHeader({ name: 'x-user-id', required: false, description: 'Optional User ID for testing' })
  @ApiResponse({ status: 200, description: 'Nâng cấp gói cước thành công' })
  @ApiResponse({ status: 400, description: 'Gói cước không hợp lệ' })
  async upgrade(@Body() dto: UpgradeSubscriptionDto, @Req() req: any) {
    const userId = req.user?.id || 1;
    return this.subscriptionService.upgradeSubscription(userId, dto.plan);
  }
}
