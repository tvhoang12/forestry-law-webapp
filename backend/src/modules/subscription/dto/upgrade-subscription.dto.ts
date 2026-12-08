import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';

export enum SubscriptionPlanEnum {
  FREE = 'free',
  PLUS = 'plus',
  PRO = 'pro',
  MAX = 'max',
}

export class UpgradeSubscriptionDto {
  @ApiProperty({
    example: 'pro',
    enum: SubscriptionPlanEnum,
    description: 'Chọn gói cước AI: plus (100.000 tokens), pro (500.000 tokens, đề xuất tin tức/tài liệu), max (2.000.000 tokens, đề xuất tin tức/tài liệu)',
  })
  @IsNotEmpty()
  @IsEnum(SubscriptionPlanEnum, {
    message: 'Gói cước phải là một trong các gói: plus, pro, max, free',
  })
  plan: SubscriptionPlanEnum;
}
