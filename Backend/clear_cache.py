"""
Script to clear all caches (Redis and in-memory).
Run this script to clear all cached data before testing new changes.
"""

import sys
import os

# Add the parent directory to the path so we can import app modules
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.core.cache import cache_service
from app.core.config import settings
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def clear_all_caches():
    """Clear all caches (Redis and in-memory)."""
    try:
        logger.info("Starting cache clearing process...")
        
        # Clear all cache using the cache service
        cleared = cache_service.clear()
        
        if cleared:
            logger.info("✅ Successfully cleared all caches!")
            logger.info(f"   - Redis cache (DB {settings.REDIS_DB}) cleared")
            logger.info("   - In-memory cache cleared")
        else:
            logger.warning("⚠️  Cache clearing completed with warnings")
        
        # Also try to clear specific patterns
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
            if deleted > 0:
                logger.info(f"   - Deleted {deleted} keys matching pattern: {pattern}")
        
        if total_deleted > 0:
            logger.info(f"✅ Deleted {total_deleted} additional cache entries by pattern")
        
        logger.info("\n✅ Cache clearing complete!")
        return True
        
    except Exception as e:
        logger.error(f"❌ Error clearing cache: {e}", exc_info=True)
        return False


if __name__ == "__main__":
    print("=" * 60)
    print("DFS Monitoring System - Cache Clearing Tool")
    print("=" * 60)
    print()
    
    success = clear_all_caches()
    
    print()
    print("=" * 60)
    if success:
        print("✅ All caches cleared successfully!")
    else:
        print("❌ Cache clearing completed with errors")
        sys.exit(1)
