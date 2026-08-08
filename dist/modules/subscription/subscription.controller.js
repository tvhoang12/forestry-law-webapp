"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const subscription_service_1 = require("./subscription.service");
const upgrade_subscription_dto_1 = require("./dto/upgrade-subscription.dto");
const user_auth_guard_1 = require("../../common/guards/user-auth.guard");
let SubscriptionController = class SubscriptionController {
    constructor(subscriptionService) {
        this.subscriptionService = subscriptionService;
    }
    getPlans() {
        return {
            message: 'Danh sách các gói cước AI',
            plans: Object.values(subscription_service_1.SubscriptionService.PLANS),
        };
    }
    async getMyPlan(req) {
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
    async upgrade(dto, req) {
        const userId = req.user?.id || 1;
        return this.subscriptionService.upgradeSubscription(userId, dto.plan);
    }
};
exports.SubscriptionController = SubscriptionController;
__decorate([
    (0, common_1.Get)('plans'),
    (0, swagger_1.ApiOperation)({
        summary: 'Danh sách các gói cước AI và giới hạn truy vấn',
        description: 'Trả về bảng thông tin các gói cá nhân (Free, Pro $3/tháng, Premium $8/tháng) và gói doanh nghiệp ($20/tháng, unlimited).',
    }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Danh sách các gói cước' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SubscriptionController.prototype, "getPlans", null);
__decorate([
    (0, common_1.Get)('my-plan'),
    (0, swagger_1.ApiOperation)({
        summary: 'Thông tin gói cước và giới hạn lượt hỏi còn lại của tôi',
        description: 'Kiểm tra gói cước hiện tại, số câu hỏi đã dùng hôm nay và lượt còn lại.',
    }),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiHeader)({ name: 'X-API-Key', required: false, description: 'Optional flapikey-...' }),
    (0, swagger_1.ApiHeader)({ name: 'x-user-id', required: false, description: 'Optional User ID for testing' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Thông tin gói cước của người dùng' }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SubscriptionController.prototype, "getMyPlan", null);
__decorate([
    (0, common_1.Post)('upgrade'),
    (0, swagger_1.ApiOperation)({
        summary: 'Đăng ký hoặc Nâng cấp gói cước AI',
        description: 'Cho phép người dùng nâng cấp lên gói cá nhân (pro $3, premium $8) hoặc doanh nghiệp ($20 unlimited).',
    }),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiHeader)({ name: 'X-API-Key', required: false, description: 'Optional flapikey-...' }),
    (0, swagger_1.ApiHeader)({ name: 'x-user-id', required: false, description: 'Optional User ID for testing' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Nâng cấp gói cước thành công' }),
    (0, swagger_1.ApiResponse)({ status: 400, description: 'Gói cước không hợp lệ' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [upgrade_subscription_dto_1.UpgradeSubscriptionDto, Object]),
    __metadata("design:returntype", Promise)
], SubscriptionController.prototype, "upgrade", null);
exports.SubscriptionController = SubscriptionController = __decorate([
    (0, swagger_1.ApiTags)('Subscription & Tokens'),
    (0, common_1.Controller)('subscription'),
    (0, common_1.UseGuards)(user_auth_guard_1.UserAuthGuard),
    __metadata("design:paramtypes", [subscription_service_1.SubscriptionService])
], SubscriptionController);
//# sourceMappingURL=subscription.controller.js.map