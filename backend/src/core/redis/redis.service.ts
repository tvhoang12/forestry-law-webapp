import { Injectable, Inject } from '@nestjs/common';
import { REDIS_CLIENT } from './redis.provider';

/**
 * RedisService — Wrapper for Redis cache operations.
 * All methods are fallback-safe: if Redis client is null (connection failed),
 * operations return default values silently without crashing the application.
 */
@Injectable()
export class RedisService {
  /** Default TTL in seconds (1 hour) */
  private readonly DEFAULT_TTL = 3600;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redisClient: any,
  ) {}

  /**
   * Check if Redis is available
   */
  isAvailable(): boolean {
    return this.redisClient !== null && this.redisClient !== undefined;
  }

  /**
   * Get a value from cache by key
   * @returns parsed JSON value, or null if key doesn't exist or Redis unavailable
   */
  async get<T = any>(key: string): Promise<T | null> {
    if (!this.isAvailable()) return null;
    try {
      const value = await this.redisClient.get(key);
      if (value === null) return null;
      return JSON.parse(value) as T;
    } catch (error: any) {
      console.warn(`[RedisService] GET error for key "${key}": ${error.message}`);
      return null;
    }
  }

  /**
   * Get raw string value from cache (no JSON parsing)
   */
  async getRaw(key: string): Promise<string | null> {
    if (!this.isAvailable()) return null;
    try {
      return await this.redisClient.get(key);
    } catch (error: any) {
      console.warn(`[RedisService] GET_RAW error for key "${key}": ${error.message}`);
      return null;
    }
  }

  /**
   * Set a value in cache with optional TTL
   * @param key Cache key
   * @param value Value to store (will be JSON.stringify-ed)
   * @param ttlSeconds TTL in seconds (default: 3600)
   */
  async set(key: string, value: any, ttlSeconds?: number): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      const serialized = JSON.stringify(value);
      const ttl = ttlSeconds ?? this.DEFAULT_TTL;
      await this.redisClient.set(key, serialized, 'EX', ttl);
      return true;
    } catch (error: any) {
      console.warn(`[RedisService] SET error for key "${key}": ${error.message}`);
      return false;
    }
  }

  /**
   * Set raw string value in cache
   */
  async setRaw(key: string, value: string, ttlSeconds?: number): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      const ttl = ttlSeconds ?? this.DEFAULT_TTL;
      await this.redisClient.set(key, value, 'EX', ttl);
      return true;
    } catch (error: any) {
      console.warn(`[RedisService] SET_RAW error for key "${key}": ${error.message}`);
      return false;
    }
  }

  /**
   * Delete a key from cache
   */
  async del(key: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      await this.redisClient.del(key);
      return true;
    } catch (error: any) {
      console.warn(`[RedisService] DEL error for key "${key}": ${error.message}`);
      return false;
    }
  }

  /**
   * Delete multiple keys matching a pattern
   */
  async delPattern(pattern: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await this.redisClient.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100,
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.redisClient.del(...keys);
        }
      } while (cursor !== '0');

      return true;
    } catch (error: any) {
      console.warn(`[RedisService] DEL_PATTERN error for pattern "${pattern}": ${error.message}`);
      return false;
    }
  }

  /**
   * Check if a key exists in cache
   */
  async exists(key: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      const result = await this.redisClient.exists(key);
      return result === 1;
    } catch (error: any) {
      console.warn(`[RedisService] EXISTS error for key "${key}": ${error.message}`);
      return false;
    }
  }

  /**
   * Increment a counter (useful for rate limiting)
   * @returns the new value, or null if unavailable
   */
  async incr(key: string, ttlSeconds?: number): Promise<number | null> {
    if (!this.isAvailable()) return null;
    try {
      const result = await this.redisClient.incr(key);
      if (ttlSeconds) {
        // Set TTL only on first increment (when value becomes 1)
        if (result === 1) {
          await this.redisClient.expire(key, ttlSeconds);
        }
      }
      return result;
    } catch (error: any) {
      console.warn(`[RedisService] INCR error for key "${key}": ${error.message}`);
      return null;
    }
  }

  /**
   * Get the TTL (time to live) of a key in seconds
   * @returns TTL in seconds, -1 if no expiry, -2 if key doesn't exist, or null if unavailable
   */
  async ttl(key: string): Promise<number | null> {
    if (!this.isAvailable()) return null;
    try {
      return await this.redisClient.ttl(key);
    } catch (error: any) {
      console.warn(`[RedisService] TTL error for key "${key}": ${error.message}`);
      return null;
    }
  }
}
