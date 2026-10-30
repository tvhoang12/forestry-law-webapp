import { Module } from '@nestjs/common';
import { UserInfoController } from './user-info.controller';
import { UserInfoService } from './user-info.service';
import { RedisModule } from '../../core/redis/redis.module';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Module({
  imports: [RedisModule],
  controllers: [UserInfoController],
  providers: [UserInfoService, JwtAuthGuard],
  exports: [UserInfoService],
})
export class UserInfoModule {}
