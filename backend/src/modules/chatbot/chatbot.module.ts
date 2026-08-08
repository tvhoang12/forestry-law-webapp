import { Module, NestModule, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
import { ApiKeyModule } from '../api-key/api-key.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { ApiKeyAuthMiddleware } from '../../common/middleware/api-key-auth.middleware';

@Module({
  imports: [ApiKeyModule, SubscriptionModule],
  controllers: [ChatbotController],
  providers: [ChatbotService],
  exports: [ChatbotService],
})
export class ChatbotModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(ApiKeyAuthMiddleware)
      .forRoutes(ChatbotController);
  }
}
