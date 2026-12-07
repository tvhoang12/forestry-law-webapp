import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './core/database/database.module';
import { RedisModule } from './core/redis/redis.module';
import { UserModule } from './modules/user/user.module';
import { AuthModule } from './modules/auth/auth.module';
import { NewsModule } from './modules/news/news.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ChatbotModule } from './modules/chatbot/chatbot.module';
// [v1.1] Khóa API chưa phát hành: không nạp ApiKeyModule (không cấp, không kiểm tra, không ghi nhật ký khóa API).
// import { ApiKeyModule } from './modules/api-key/api-key.module';
import { SubscriptionModule } from './modules/subscription/subscription.module';
import { UserInfoModule } from './modules/user-info/user-info.module';
import { AiExceptionFilter } from './common/filters/ai-exception.filter';
import { PaymentModule } from './modules/payment/payment.module';
// AppointmentsModule (đặt lịch tư vấn) đang phát triển, chưa chính thức: cố ý KHÔNG import,
// nên không có route /api/appointments. Endpoint lịch hẹn trong user-info cũng bị tắt.
// import { AppointmentsModule } from './modules/appointments/appointments.module';


@Module({
  imports: [
    DatabaseModule,
    RedisModule,
    UserModule,
    AuthModule,
    UserInfoModule,
    NewsModule,
    DocumentsModule,
    ChatbotModule,
    // ApiKeyModule, // [v1.1] Khóa API chưa phát hành
    SubscriptionModule,
    PaymentModule,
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
export class AppModule { }
