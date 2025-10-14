import { createClient, RedisClientType } from 'redis';

let redisClient: RedisClientType;

export const initializeRedis = async (): Promise<RedisClientType> => {
  try {
    if (!redisClient) {
      redisClient = createClient({
        url: process.env.REDIS_URL || 'redis://localhost:6379',
        socket: {
          reconnectStrategy: (retries) => Math.min(retries * 50, 500),
        },
      });

      redisClient.on('error', (err) => {
        console.error('❌ Redis Client Error:', err);
      });

      redisClient.on('connect', () => {
        console.log('🔗 Redis Client Connected');
      });

      redisClient.on('ready', () => {
        console.log('✅ Redis Client Ready');
      });

      redisClient.on('end', () => {
        console.log('🔌 Redis Client Disconnected');
      });

      await redisClient.connect();
      console.log('📦 Redis connected successfully');
    }
    
    return redisClient;
  } catch (error) {
    console.error('❌ Redis connection failed:', error);
    // Don't throw error to allow app to continue without Redis
    return null as any;
  }
};

export const disconnectRedis = async (): Promise<void> => {
  try {
    if (redisClient && redisClient.isOpen) {
      await redisClient.quit();
      console.log('📦 Redis disconnected');
    }
  } catch (error) {
    console.error('❌ Redis disconnection failed:', error);
  }
};

export { redisClient };