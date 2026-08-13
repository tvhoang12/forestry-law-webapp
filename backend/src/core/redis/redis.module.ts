import { Module, Global } from '@nestjs/common';
import { redisProvider, REDIS_CLIENT } from './redis.provider';
import { RedisService } from './redis.service';

/**
 * RedisModule — Global module providing Redis client & cache service.
 * Registers REDIS_CLIENT provider (graceful fallback to null if unavailable)
 * and RedisService for convenient cache operations.
 */
@Global()
@Module({
  providers: [redisProvider, RedisService],
  exports: [REDIS_CLIENT, RedisService],
})
export class RedisModule {}
