import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables
dotenv.config({ path: path.join(process.cwd(), '.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

/**
 * REDIS_CLIENT Provider
 * Kết nối Redis sử dụng ioredis, với graceful fallback khi không kết nối được.
 * Token: 'REDIS_CLIENT'
 */
export const REDIS_CLIENT = 'REDIS_CLIENT';

export const redisProvider = {
  provide: REDIS_CLIENT,
  useFactory: async () => {
    const Redis = await import('ioredis');
    const RedisClient = Redis.default;

    const host = process.env.REDIS_HOST || 'localhost';
    const port = parseInt(process.env.REDIS_PORT || '6379', 10);
    const password = process.env.REDIS_PASSWORD || undefined;

    try {
      const client = new RedisClient({
        host,
        port,
        password,
        maxRetriesPerRequest: 3,
        retryStrategy(times: number) {
          if (times > 5) {
            console.warn(`[Redis] Max retry attempts reached. Giving up.`);
            return null; // Stop retrying
          }
          return Math.min(times * 200, 2000);
        },
        lazyConnect: true,
      });

      // Attach error handler to prevent unhandled exceptions
      client.on('error', (err: Error) => {
        console.warn(`[Redis] Connection error: ${err.message}`);
      });

      client.on('connect', () => {
        console.log(`[Redis] Connected to ${host}:${port} successfully.`);
      });

      // Attempt connection
      await client.connect();

      return client;
    } catch (error: any) {
      console.warn(`[Redis] Failed to connect to ${host}:${port}. Falling back to null (cache disabled). Error: ${error.message}`);
      return null;
    }
  },
};
