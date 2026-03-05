"""
Cache middleware for automatic response caching.
"""

import json
import hashlib
from typing import Callable
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import StreamingResponse
from app.core.cache import cache_service
from app.core.config import settings
import logging

logger = logging.getLogger(__name__)


class CacheMiddleware(BaseHTTPMiddleware):
    """
    Middleware for automatic response caching.
    
    Caches GET requests based on URL and query parameters.
    Designed for read-heavy dashboard operations.
    """
    
    # Cacheable paths (GET requests only)
    CACHEABLE_PATHS = [
        "/api/customers",
        "/api/loans",
        "/api/customers/",
        "/api/loans/",
    ]
    
    # Paths that should not be cached
    NO_CACHE_PATHS = [
        "/auth",
        "/health",
        "/api/customers/charts",
        "/api/customers/loans/over-period",
        "/api/customers/stats/summary",
    ]
    
    def __init__(self, app, default_ttl: int = 300):
        """
        Initialize cache middleware.
        
        Args:
            app: FastAPI application
            default_ttl: Default cache TTL in seconds
        """
        super().__init__(app)
        self.default_ttl = default_ttl
    
    def _should_cache(self, request: Request) -> bool:
        """
        Determine if request should be cached.
        
        Args:
            request: FastAPI request object
            
        Returns:
            True if request should be cached
        """
        # Only cache GET requests
        if request.method != "GET":
            return False

        # Allow clients to bypass cache when they need fresh data
        if "cache_bust" in request.query_params:
            return False
        cache_control = request.headers.get("cache-control", "").lower()
        if "no-cache" in cache_control or "no-store" in cache_control:
            return False
        if request.headers.get("x-cache-bust"):
            return False
        
        path = request.url.path
        
        # Don't cache excluded paths
        for no_cache_path in self.NO_CACHE_PATHS:
            if path.startswith(no_cache_path):
                return False
        
        # Check if path is cacheable
        for cacheable_path in self.CACHEABLE_PATHS:
            if path.startswith(cacheable_path):
                return True
        
        return False
    
    def _generate_cache_key(self, request: Request) -> str:
        """
        Generate cache key from request.
        
        Args:
            request: FastAPI request object
            
        Returns:
            Cache key string
        """
        path = request.url.path
        query_string = str(request.url.query)
        
        # Include query parameters in cache key
        key_string = f"{path}?{query_string}" if query_string else path
        
        # Hash long keys
        if len(key_string) > 200:
            key_hash = hashlib.md5(key_string.encode()).hexdigest()
            return f"cache:{path}:{key_hash}"
        
        return f"cache:{key_string}"
    
    def _get_cache_ttl(self, path: str) -> int:
        """
        Get cache TTL for a specific path.
        
        Args:
            path: Request path
            
        Returns:
            Cache TTL in seconds
        """
        # Use different TTLs based on path
        if "/api/customers" in path:
            return settings.CACHE_TTL_SEARCH_RESULTS
        elif "/api/loans" in path:
            return settings.CACHE_TTL_SEARCH_RESULTS
        
        return self.default_ttl
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        """
        Process request through middleware.
        
        Args:
            request: FastAPI request object
            call_next: Next middleware/route handler
            
        Returns:
            Response object
        """
        # Check if request should be cached
        if not self._should_cache(request):
            return await call_next(request)
        
        # Generate cache key
        cache_key = self._generate_cache_key(request)
        
        # Try to get from cache
        cached_response = cache_service.get(cache_key)
        if cached_response is not None:
            logger.debug(f"Cache hit for {request.url.path}")
            return Response(
                content=json.dumps(cached_response),
                media_type="application/json",
                headers={
                    "X-Cache": "HIT",
                    "Cache-Control": f"public, max-age={self._get_cache_ttl(request.url.path)}"
                }
            )
        
        # Cache miss - process request
        logger.debug(f"Cache miss for {request.url.path}")
        response = await call_next(request)
        
        # Cache successful GET responses
        if response.status_code == 200:
            try:
                # Read response body
                body = b""
                if hasattr(response, 'body_iterator'):
                    async for chunk in response.body_iterator:
                        body += chunk
                elif hasattr(response, 'body'):
                    body = response.body
                
                # Parse JSON response
                try:
                    response_data = json.loads(body.decode())
                    
                    # Store in cache
                    ttl = self._get_cache_ttl(request.url.path)
                    cache_service.set(cache_key, response_data, ttl=ttl)
                    
                    # Return response with cache headers
                    return Response(
                        content=body,
                        status_code=response.status_code,
                        headers={
                            **dict(response.headers),
                            "X-Cache": "MISS",
                            "Cache-Control": f"public, max-age={ttl}"
                        },
                        media_type=response.media_type
                    )
                except (json.JSONDecodeError, UnicodeDecodeError):
                    # Not JSON or can't decode - don't cache
                    pass
            except Exception as e:
                logger.warning(f"Error caching response: {e}")
        
        return response

