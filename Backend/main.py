"""
Main application entry point for the DFS Monitoring System.
"""

import uvicorn
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi import Request
from app.core.config import settings
from app.db.connection import init_database, check_database_connection
from app.middleware.cache_middleware import CacheMiddleware

# Import routers - do this after app creation to avoid import-time errors
try:
    from app.api import customers, loans, auth, cache
    logger_import = logging.getLogger(__name__)
    logger_import.info("Successfully imported API routers")
except Exception as e:
    logger_import = logging.getLogger(__name__)
    logger_import.error(f"Failed to import API routers: {e}")
    raise

# Configure logging
logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

# Create FastAPI application
app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    debug=settings.DEBUG
)

# Log every incoming request (helps diagnose "backend logs are static")
@app.middleware("http")
async def log_incoming_requests(request: Request, call_next):
    logger = logging.getLogger("app.requests")
    logger.info(
        "Incoming request: %s %s (origin=%s)",
        request.method,
        request.url.path,
        request.headers.get("origin"),
    )
    response = await call_next(request)
    logger.info(
        "Completed request: %s %s -> %s",
        request.method,
        request.url.path,
        response.status_code,
    )
    return response

# Configure CORS
# This dashboard is commonly accessed from different local/network origins during development.
# Allow all origins and headers. We keep allow_credentials=False (we use Bearer tokens, not cookies).
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Add cache middleware for read-heavy operations
app.add_middleware(
    CacheMiddleware,
    default_ttl=300  # 5 minutes default cache TTL
)

# Include API routers
try:
    app.include_router(auth.auth_router)
    app.include_router(customers.router)
    app.include_router(loans.router)
    app.include_router(cache.router)
    logger.info("API routers registered successfully")
except Exception as e:
    logger.error(f"Failed to register API routers: {e}")
    raise


@app.on_event("startup")
async def startup_event():
    """Initialize database and perform startup tasks."""
    logger.info(f"Starting {settings.APP_NAME} v{settings.APP_VERSION}")
    
    # Check database connection
    if check_database_connection():
        logger.info("Database connection successful")
    else:
        logger.error("Database connection failed")
    
    # Initialize database tables
    try:
        init_database()
        logger.info("Database initialization completed")
    except Exception as e:
        logger.error(f"Database initialization failed: {e}")
        raise


@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup tasks on application shutdown."""
    logger.info("Shutting down application")


@app.get("/")
async def root():
    """Root endpoint."""
    return {
        "message": f"Welcome to {settings.APP_NAME}",
        "version": settings.APP_VERSION,
        "status": "running"
    }


@app.get("/health")
async def health_check():
    """Health check endpoint."""
    db_status = check_database_connection()
    return {
        "status": "healthy" if db_status else "unhealthy",
        "database": "connected" if db_status else "disconnected",
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION
    }


@app.get("/routes")
async def list_routes():
    """List all registered routes for debugging."""
    routes = []
    for route in app.routes:
        if hasattr(route, "path") and hasattr(route, "methods"):
            routes.append({
                "path": route.path,
                "methods": list(route.methods) if route.methods else []
            })
    return {"routes": routes}


if __name__ == "__main__":
    """
    Run the FastAPI application using uvicorn.
    
    When running with: python main.py
    - Uses port 8008 automatically
    
    When running with: uvicorn main:app
    - Must specify port: uvicorn main:app --host 0.0.0.0 --port 8008 --workers 4
    - Otherwise defaults to port 8000
    """
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8005,
        reload=settings.DEBUG,
        log_level=settings.LOG_LEVEL.lower()
    )
