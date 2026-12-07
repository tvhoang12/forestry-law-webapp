import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
// import { ApiKeyModule } from '../api-key/api-key.module'; // [v1.1] Khóa API chưa phát hành
import { SubscriptionModule } from '../subscription/subscription.module';
// [v1.1] Khóa API chưa phát hành: không chạy ApiKeyAuthMiddleware (xác thực khóa, ghi ApiKeyLogs) trước chatbot.
// import { ApiKeyAuthMiddleware } from '../../common/middleware/api-key-auth.middleware';

@Module({
  imports: [SubscriptionModule], // [v1.1] Khóa API chưa phát hành: bỏ ApiKeyModule
  controllers: [ChatbotController],
  providers: [ChatbotService],
  exports: [ChatbotService],
})
export class ChatbotModule implements NestModule {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  configure(consumer: MiddlewareConsumer) {
    // consumer
    //   .apply(ApiKeyAuthMiddleware)
    //   .forRoutes(ChatbotController);
  }
}
