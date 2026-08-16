import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AppService } from './app.service';
import { RedisService } from './core/redis/redis.service';
import { poolPromise } from './core/database/database.provider';

@ApiTags('App')
@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly redisService: RedisService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Base route health check' })
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  @ApiOperation({ summary: 'Detailed system services health check (Database & Redis)' })
  async getHealth() {
    const dbPool = await poolPromise;
    const dbConnected = !!dbPool;

    const redisAvailable = this.redisService.isAvailable();
    let redisWriteReadTest = false;
    let redisPingRes = 'failed';

    if (redisAvailable) {
      try {
        // Run a simple write/read/delete test to verify full Redis capability
        const testKey = 'healthcheck:test_key';
        const testVal = 'ok_' + Date.now();
        await this.redisService.set(testKey, testVal, 10);
        const retrieved = await this.redisService.get(testKey);
        await this.redisService.del(testKey);

        if (retrieved === testVal) {
          redisWriteReadTest = true;
          redisPingRes = 'pong';
        }
      } catch (err: any) {
        console.warn('[HealthCheck] Redis self-test error:', err.message);
      }
    }

    const allOk = dbConnected && redisWriteReadTest;

    return {
      status: allOk ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        database: {
          status: dbConnected ? 'connected' : 'disconnected',
          type: process.env.DB_TYPE || 'mysql',
        },
        redis: {
          status: redisAvailable ? 'connected' : 'disconnected',
          ping: redisPingRes,
          writeReadTest: redisWriteReadTest ? 'passed' : 'failed',
        },
      },
    };
  }
}

