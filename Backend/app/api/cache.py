"""
Cache management API endpoints.
"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from app.db.connection import get_db
from app.core.cache import cache_service
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/cache", tags=["cache"])


@router.post("/clear")
async def clear_cache():
    """
    Clear all caches (Redis and in-memory).
    
    Use this endpoint to clear all cached data when you need fresh data.
    """
    try:
        logger.info("Cache clear requested via API")
        
        # Clear all cache
        cleared = cache_service.clear()
        
        if cleared:
            # Also clear specific patterns
            patterns_to_clear = [
                "api:*",
                "customers:*",
                "loans:*",
                "stats:*"
            ]
            
            total_deleted = 0
            for pattern in patterns_to_clear:
                deleted = cache_service.delete_pattern(pattern)
                total_deleted += deleted
            
            return {
                "success": True,
                "message": "All caches cleared successfully",
                "pattern_deletions": total_deleted
            }
        else:
            return {
                "success": False,
                "message": "Cache clearing completed with warnings"
            }
            
    except Exception as e:
        logger.error(f"Error clearing cache: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Error clearing cache: {str(e)}"
        )


@router.post("/clear/pattern/{pattern}")
async def clear_cache_pattern(pattern: str):
    """
    Clear cache entries matching a specific pattern.
    
    Args:
        pattern: Cache key pattern (e.g., "customers:*", "api:stats:*")
    
    Example:
        POST /api/cache/clear/pattern/customers:*
    """
    try:
        logger.info(f"Cache clear pattern requested: {pattern}")
        
        deleted = cache_service.delete_pattern(pattern)
        
        return {
            "success": True,
            "pattern": pattern,
            "deleted_count": deleted,
            "message": f"Deleted {deleted} cache entries matching pattern: {pattern}"
        }
        
    except Exception as e:
        logger.error(f"Error clearing cache pattern: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Error clearing cache pattern: {str(e)}"
        )


@router.get("/status")
async def get_cache_status():
    """
    Get cache status and information.
    """
    try:
        redis_client = cache_service._get_redis_client()
        
        status = {
            "enabled": cache_service._enabled,
            "redis_connected": redis_client is not None,
            "memory_cache_size": len(cache_service._memory_cache)
        }
        
        if redis_client:
            try:
                info = redis_client.info()
                status.update({
                    "redis_db": cache_service._redis_client.connection_pool.connection_kwargs.get('db', 0),
                    "redis_keys": redis_client.dbsize(),
                    "redis_used_memory": info.get('used_memory_human', 'N/A')
                })
            except Exception as e:
                logger.warning(f"Could not get Redis info: {e}")
        
        return status
        
    except Exception as e:
        logger.error(f"Error getting cache status: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Error getting cache status: {str(e)}"
        )
