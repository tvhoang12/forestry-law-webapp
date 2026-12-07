import { Module } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { SubscriptionController } from './subscription.controller';
// import { ApiKeyModule } from '../api-key/api-key.module'; // [v1.1] Khóa API chưa phát hành

@Module({
  imports: [], // [v1.1] Khóa API chưa phát hành: bỏ ApiKeyModule
  controllers: [SubscriptionController],
  providers: [SubscriptionService],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
