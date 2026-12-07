import { Module } from '@nestjs/common';
import { PaymentController, SepayWebhookController } from './payment.controller';
import { PaymentService } from './payment.service';
import { SubscriptionModule } from '../subscription/subscription.module';
// import { ApiKeyModule } from '../api-key/api-key.module'; // [v1.1] Khóa API chưa phát hành

@Module({
  imports: [SubscriptionModule], // [v1.1] Khóa API chưa phát hành: bỏ ApiKeyModule
  controllers: [PaymentController, SepayWebhookController],
  providers: [PaymentService],
  exports: [PaymentService],
})
export class PaymentModule { }

