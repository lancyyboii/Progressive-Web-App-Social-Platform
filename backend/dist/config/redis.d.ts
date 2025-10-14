import { RedisClientType } from 'redis';
declare let redisClient: RedisClientType;
export declare const initializeRedis: () => Promise<RedisClientType>;
export declare const disconnectRedis: () => Promise<void>;
export { redisClient };
//# sourceMappingURL=redis.d.ts.map