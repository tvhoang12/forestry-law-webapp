import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { UserModule } from './Modules/user/user.module';
import { AuthModule } from './Modules/auth/auth.module';
import { AppointmentsModule } from './Modules/appointments/appointments.module';
import { NewsModule } from './Modules/news/news.module';
import { DocumentsModule } from './Modules/documents/documents.module';
import { ChatbotModule } from './Modules/chatbot/chatbot.module';
import { ApiKeyModule } from './Modules/api-key/api-key.module';

@Module({
  imports: [
    DatabaseModule,
    UserModule,
    AuthModule,
    AppointmentsModule,
    NewsModule,
    DocumentsModule,
    ChatbotModule,
    ApiKeyModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
