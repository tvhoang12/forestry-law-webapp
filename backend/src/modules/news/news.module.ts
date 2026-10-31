import { Module } from '@nestjs/common';
import { NewsController } from './news.controller';
import { NewsService } from './news.service';
import { SubscriptionModule } from '../subscription/subscription.module';
import { ApiKeyModule } from '../api-key/api-key.module';

@Module({
  imports: [SubscriptionModule, ApiKeyModule],
  controllers: [NewsController],
  providers: [NewsService],
  exports: [NewsService],
})
export class NewsModule {}
