import { AppService } from './app.service';
import { RedisService } from './core/redis/redis.service';
export declare class AppController {
    private readonly appService;
    private readonly redisService;
    constructor(appService: AppService, redisService: RedisService);
    getHello(): string;
    getHealth(): Promise<{
        status: string;
        timestamp: string;
        services: {
            database: {
                status: string;
                type: string;
            };
            redis: {
                status: string;
                ping: string;
                writeReadTest: string;
            };
        };
    }>;
}
