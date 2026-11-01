import { Module } from '@nestjs/common';
import { PaymentController, SepayWebhookController } from './payment.controller';
import { PaymentService } from './payment.service';
import { SubscriptionModule } from '../subscription/subscription.module';
import { ApiKeyModule } from '../api-key/api-key.module';

@Module({
  imports: [SubscriptionModule, ApiKeyModule],
  controllers: [PaymentController, SepayWebhookController],
  providers: [PaymentService],
  exports: [PaymentService],
})
export class PaymentModule { }

