const Redis = require('ioredis');

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
let redis = null;
let isRedisAvailable = false;

try {
  redis = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    retryStrategy(times) {
      if (times > 5) {
        return null; // Stop retrying after 5 attempts
      }
      return Math.min(times * 1000, 3000);
    },
    lazyConnect: false
  });

  redis.on('connect', () => {
    console.log('✅ Redis connected successfully on', redisUrl);
    isRedisAvailable = true;
  });

  redis.on('error', (err) => {
    if (isRedisAvailable) {
      console.warn('⚠️ Redis error:', err.message);
    }
    isRedisAvailable = false;
  });
} catch (e) {
  console.warn('⚠️ Could not initialize Redis client, running with in-memory fallback:', e.message);
  isRedisAvailable = false;
}

const getCache = async (key) => {
  if (!isRedisAvailable || !redis) return null;
  try {
    const data = await redis.get(key);
    return data ? JSON.parse(data) : null;
  } catch (err) {
    return null;
  }
};

const setCache = async (key, value, ttlSeconds = 3600) => {
  if (!isRedisAvailable || !redis) return false;
  try {
    const str = JSON.stringify(value);
    if (ttlSeconds) {
      await redis.setex(key, ttlSeconds, str);
    } else {
      await redis.set(key, str);
    }
    return true;
  } catch (err) {
    return false;
  }
};

const delCache = async (key) => {
  if (!isRedisAvailable || !redis) return false;
  try {
    await redis.del(key);
    return true;
  } catch (err) {
    return false;
  }
};

const delPattern = async (pattern) => {
  if (!isRedisAvailable || !redis) return false;
  try {
    const keys = await redis.keys(pattern);
    if (keys && keys.length > 0) {
      await redis.del(...keys);
    }
    return true;
  } catch (err) {
    return false;
  }
};

module.exports = {
  redis,
  isRedisAvailable: () => isRedisAvailable,
  getCache,
  setCache,
  delCache,
  delPattern
};
