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
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpgradeSubscriptionDto = exports.SubscriptionPlanEnum = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
var SubscriptionPlanEnum;
(function (SubscriptionPlanEnum) {
    SubscriptionPlanEnum["FREE"] = "free";
    SubscriptionPlanEnum["PRO"] = "pro";
    SubscriptionPlanEnum["PREMIUM"] = "premium";
    SubscriptionPlanEnum["BUSINESS"] = "business";
})(SubscriptionPlanEnum || (exports.SubscriptionPlanEnum = SubscriptionPlanEnum = {}));
class UpgradeSubscriptionDto {
}
exports.UpgradeSubscriptionDto = UpgradeSubscriptionDto;
__decorate([
    (0, swagger_1.ApiProperty)({
        example: 'pro',
        enum: SubscriptionPlanEnum,
        description: 'Select subscription plan: free ($0/mo, 10 questions/day), pro ($3/mo, 100 questions/day), premium ($8/mo, 1000 questions/day), business ($20/mo, unlimited)',
    }),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.IsEnum)(SubscriptionPlanEnum, {
        message: 'Plan must be one of: free, pro, premium, business',
    }),
    __metadata("design:type", String)
], UpgradeSubscriptionDto.prototype, "plan", void 0);
//# sourceMappingURL=upgrade-subscription.dto.js.map