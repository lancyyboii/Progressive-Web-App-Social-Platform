"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.redisClient = exports.disconnectRedis = exports.initializeRedis = void 0;
const redis_1 = require("redis");
let redisClient;
const initializeRedis = async () => {
    try {
        if (!redisClient) {
            exports.redisClient = redisClient = (0, redis_1.createClient)({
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
    }
    catch (error) {
        console.error('❌ Redis connection failed:', error);
        return null;
    }
};
exports.initializeRedis = initializeRedis;
const disconnectRedis = async () => {
    try {
        if (redisClient && redisClient.isOpen) {
            await redisClient.quit();
            console.log('📦 Redis disconnected');
        }
    }
    catch (error) {
        console.error('❌ Redis disconnection failed:', error);
    }
};
exports.disconnectRedis = disconnectRedis;
//# sourceMappingURL=redis.js.map