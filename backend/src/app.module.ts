import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './core/database/database.module';
import { RedisModule } from './core/redis/redis.module';
import { UserModule } from './modules/user/user.module';
import { AuthModule } from './modules/auth/auth.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { NewsModule } from './modules/news/news.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ChatbotModule } from './modules/chatbot/chatbot.module';
import { ApiKeyModule } from './modules/api-key/api-key.module';
import { SubscriptionModule } from './modules/subscription/subscription.module';
import { AiExceptionFilter } from './common/filters/ai-exception.filter';

@Module({
  imports: [
    DatabaseModule,
    RedisModule,
    UserModule,
    AuthModule,
    AppointmentsModule,
    NewsModule,
    DocumentsModule,
    ChatbotModule,
    ApiKeyModule,
    SubscriptionModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_FILTER,
      useClass: AiExceptionFilter,
    },
  ],
})
export class AppModule {}
