import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';

export enum SubscriptionPlanEnum {
  FREE = 'free',
  PRO = 'pro',
  PREMIUM = 'premium',
  BUSINESS = 'business',
}

export class UpgradeSubscriptionDto {
  @ApiProperty({
    example: 'pro',
    enum: SubscriptionPlanEnum,
    description: 'Select subscription plan: free ($0/mo, 10 questions/day), pro ($3/mo, 100 questions/day), premium ($8/mo, 1000 questions/day), business ($20/mo, unlimited)',
  })
  @IsNotEmpty()
  @IsEnum(SubscriptionPlanEnum, {
    message: 'Plan must be one of: free, pro, premium, business',
  })
  plan: SubscriptionPlanEnum;
}
