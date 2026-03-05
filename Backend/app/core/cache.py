"""
Caching service abstraction for Redis and in-memory caching.
Provides a unified interface for caching operations.
"""

import json
import hashlib
from typing import Optional, Any, Callable
from functools import wraps
import logging

logger = logging.getLogger(__name__)


class CacheService:
    """
    Cache service abstraction.
    
    Supports both Redis (when available) and in-memory fallback.
    Designed for easy integration with Redis in the future.
    """
    
    def __init__(self):
        """Initialize cache service."""
        self._redis_client = None
        self._memory_cache = {}  # Fallback in-memory cache
        self._enabled = True
        self._redis_checked = False
    
    def _get_redis_client(self):
        """
        Get Redis client (lazy initialization).
        
        Returns:
            Redis client or None if not available
        """
        if self._redis_client is False:
            return None

        if self._redis_client is None and not self._redis_checked:
            try:
                import redis
                from app.core.config import settings

                if not settings.REDIS_ENABLED:
                    self._redis_client = False
                    self._redis_checked = True
                    return None
                
                self._redis_client = redis.Redis(
                    host=settings.REDIS_HOST,
                    port=settings.REDIS_PORT,
                    db=settings.REDIS_DB,
                    password=settings.REDIS_PASSWORD,
                    decode_responses=True,
                    socket_connect_timeout=1,
                    socket_timeout=1
                )
                # Test connection
                self._redis_client.ping()
                logger.info("Redis connection established")
            except Exception as e:
                logger.warning(f"Redis not available, using in-memory cache: {e}")
                self._redis_client = False
            finally:
                self._redis_checked = True
        
        return self._redis_client
    
    def get(self, key: str) -> Optional[Any]:
        """
        Get value from cache.
        
        Args:
            key: Cache key
            
        Returns:
            Cached value or None if not found
        """
        if not self._enabled:
            return None
        
        redis_client = self._get_redis_client()
        
        if redis_client:
            try:
                value = redis_client.get(key)
                if value:
                    return json.loads(value)
            except Exception as e:
                logger.warning(f"Redis get error for key {key}: {e}")
        
        # Fallback to memory cache
        return self._memory_cache.get(key)
    
    def set(
        self,
        key: str,
        value: Any,
        ttl: Optional[int] = None
    ) -> bool:
        """
        Set value in cache.
        
        Args:
            key: Cache key
            value: Value to cache
            ttl: Time to live in seconds (optional)
            
        Returns:
            True if successful, False otherwise
        """
        if not self._enabled:
            return False
        
        try:
            serialized_value = json.dumps(value)
        except (TypeError, ValueError) as e:
            logger.error(f"Failed to serialize value for cache: {e}")
            return False
        
        redis_client = self._get_redis_client()
        
        if redis_client:
            try:
                if ttl:
                    redis_client.setex(key, ttl, serialized_value)
                else:
                    redis_client.set(key, serialized_value)
                return True
            except Exception as e:
                logger.warning(f"Redis set error for key {key}: {e}")
        
        # Fallback to memory cache
        self._memory_cache[key] = value
        return True
    
    def delete(self, key: str) -> bool:
        """
        Delete value from cache.
        
        Args:
            key: Cache key
            
        Returns:
            True if successful, False otherwise
        """
        redis_client = self._get_redis_client()
        
        if redis_client:
            try:
                redis_client.delete(key)
            except Exception as e:
                logger.warning(f"Redis delete error for key {key}: {e}")
        
        # Also remove from memory cache
        self._memory_cache.pop(key, None)
        return True
    
    def delete_pattern(self, pattern: str) -> int:
        """
        Delete all keys matching pattern.
        
        Args:
            pattern: Key pattern (e.g., "customers:*")
            
        Returns:
            Number of keys deleted
        """
        redis_client = self._get_redis_client()
        deleted = 0
        
        if redis_client:
            try:
                keys = redis_client.keys(pattern)
                if keys:
                    deleted = redis_client.delete(*keys)
            except Exception as e:
                logger.warning(f"Redis delete_pattern error for pattern {pattern}: {e}")
        
        # Also remove from memory cache
        memory_keys = [k for k in self._memory_cache.keys() if pattern.replace('*', '') in k]
        for key in memory_keys:
            self._memory_cache.pop(key, None)
            deleted += 1
        
        return deleted
    
    def clear(self) -> bool:
        """
        Clear all cache.
        
        Returns:
            True if successful
        """
        redis_client = self._get_redis_client()
        
        if redis_client:
            try:
                redis_client.flushdb()
            except Exception as e:
                logger.warning(f"Redis clear error: {e}")
        
        self._memory_cache.clear()
        return True
    
    def generate_cache_key(
        self,
        prefix: str,
        **kwargs
    ) -> str:
        """
        Generate a cache key from prefix and parameters.
        
        Args:
            prefix: Key prefix (e.g., "customers")
            **kwargs: Key-value pairs to include in key
            
        Returns:
            Cache key string
        """
        # Sort kwargs for consistent key generation
        sorted_kwargs = sorted(kwargs.items())
        key_parts = [f"{k}:{v}" for k, v in sorted_kwargs if v is not None]
        key_string = f"{prefix}:{':'.join(key_parts)}" if key_parts else prefix
        
        # Hash long keys to keep them manageable
        if len(key_string) > 200:
            key_hash = hashlib.md5(key_string.encode()).hexdigest()
            return f"{prefix}:{key_hash}"
        
        return key_string


# Global cache service instance
cache_service = CacheService()


def cached(
    ttl: Optional[int] = None,
    key_prefix: Optional[str] = None,
    key_func: Optional[Callable] = None
):
    """
    Decorator for caching function results.
    
    Args:
        ttl: Time to live in seconds
        key_prefix: Cache key prefix
        key_func: Optional function to generate cache key from arguments
        
    Example:
        @cached(ttl=3600, key_prefix="customers")
        def get_customers(skip, limit):
            ...
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        def wrapper(*args, **kwargs):
            # Generate cache key
            if key_func:
                cache_key = key_func(*args, **kwargs)
            elif key_prefix:
                # Generate key from function name and arguments
                key_parts = [key_prefix, func.__name__]
                for arg in args:
                    if isinstance(arg, (str, int, float, bool)):
                        key_parts.append(str(arg))
                for k, v in sorted(kwargs.items()):
                    if isinstance(v, (str, int, float, bool)):
                        key_parts.append(f"{k}:{v}")
                cache_key = cache_service.generate_cache_key(":".join(key_parts))
            else:
                cache_key = cache_service.generate_cache_key(func.__name__, **kwargs)
            
            # Try to get from cache
            cached_value = cache_service.get(cache_key)
            if cached_value is not None:
                logger.debug(f"Cache hit for key: {cache_key}")
                return cached_value
            
            # Cache miss - execute function
            logger.debug(f"Cache miss for key: {cache_key}")
            result = func(*args, **kwargs)
            
            # Store in cache
            cache_service.set(cache_key, result, ttl=ttl)
            
            return result
        
        return wrapper
    return decorator

