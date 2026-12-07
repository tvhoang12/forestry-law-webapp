import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { SubscriptionModule } from '../subscription/subscription.module';
// import { ApiKeyModule } from '../api-key/api-key.module'; // [v1.1] Khóa API chưa phát hành

@Module({
  imports: [SubscriptionModule], // [v1.1] Khóa API chưa phát hành: bỏ ApiKeyModule
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
