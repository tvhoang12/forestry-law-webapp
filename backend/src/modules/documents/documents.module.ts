import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { SubscriptionModule } from '../subscription/subscription.module';
import { ApiKeyModule } from '../api-key/api-key.module';

@Module({
  imports: [SubscriptionModule, ApiKeyModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
