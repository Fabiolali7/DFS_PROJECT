"""

Database connection management for banking recommendation system.

Handles SQLAlchemy engine, session management, and connection health checks.

"""



import os

import logging

from sqlalchemy import create_engine, text

from sqlalchemy.orm import sessionmaker, Session

from sqlalchemy.exc import SQLAlchemyError
from fastapi import HTTPException

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker

from typing import Generator, AsyncGenerator, Optional, TYPE_CHECKING

from contextlib import asynccontextmanager

from app.core.config import settings



if TYPE_CHECKING:

    from app.db.models import User



# Configure logging

logger = logging.getLogger(__name__)



# Database configuration - use settings from config.py

DATABASE_URL = os.getenv("DATABASE_URL", settings.DATABASE_URL)



# Check if MSSQL to configure engine appropriately

_is_mssql = 'mssql' in DATABASE_URL.lower() or 'sqlserver' in DATABASE_URL.lower()



# Create SQLAlchemy engine with optimized connection pooling

# Note: implicit_returning=False is needed for MSSQL when triggers are enabled

# because MSSQL doesn't allow OUTPUT clause with triggers

engine = create_engine(

    DATABASE_URL,

    echo=False,  # Set to True for SQL query logging

    # Connection pool configuration for better performance

    pool_size=20,              # Number of connections to maintain in pool

    max_overflow=30,           # Additional connections allowed beyond pool_size

    pool_pre_ping=True,        # Validate connections before use

    pool_recycle=3600,         # Recycle connections every hour (3600 seconds)

    pool_timeout=30,           # Timeout when getting connection from pool

    # Disable implicit returning for MSSQL to avoid OUTPUT clause conflicts with triggers

    implicit_returning=not _is_mssql,  # False for MSSQL, True for others

    # Connection arguments for better performance

    connect_args={

        "timeout": 60,         # Connection timeout

        "check_same_thread": False  # Allow sharing connections across threads

    }

)



# Create session factory

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)



# Async database configuration - convert sync URL to async format
# Replace mssql+pyodbc with mssql+aioodbc for async operations
ASYNC_DATABASE_URL = os.getenv(
    "ASYNC_DATABASE_URL", 
    DATABASE_URL.replace("mssql+pyodbc://", "mssql+aioodbc://")
)



# Create async SQLAlchemy engine

async_engine = create_async_engine(

    ASYNC_DATABASE_URL,

    echo=False,  # Set to True for SQL query logging

    # Async connection pool configuration

    pool_size=25,              # Larger pool for async operations

    max_overflow=40,           # More overflow connections

    pool_pre_ping=True,        # Validate connections before use

    pool_recycle=3600,         # Recycle connections every hour

    pool_timeout=30,           # Timeout when getting connection from pool

    # Async-specific settings

    future=True,               # Use SQLAlchemy 2.0 style

)



# Create async session factory

AsyncSessionLocal = async_sessionmaker(

    bind=async_engine,

    class_=AsyncSession,

    expire_on_commit=False,    # Don't expire objects after commit

    autoflush=False,           # Manual control over flushing

    autocommit=False

)





def set_current_user(session: Session, username: str) -> None:

    """

    Set the current user for trigger access.

    - For MySQL: Uses user-defined variable @current_user

    - For MSSQL: Uses CONTEXT_INFO

    

    Args:

        session: SQLAlchemy database session

        username: Username of the current user

    """

    try:

        # Detect database type from connection URL

        db_url = str(session.bind.url) if hasattr(session, 'bind') and session.bind else ""

        

        if 'mssql' in db_url.lower() or 'sqlserver' in db_url.lower():

            # MSSQL: Use CONTEXT_INFO

            # CONTEXT_INFO requires VARBINARY(128)

            # Convert username to bytes, pad to 128 bytes, then convert to hex

            username_bytes = username.encode('utf-8')[:128]  # Limit to 128 bytes

            username_bytes = username_bytes.ljust(128, b'\x00')[:128]  # Pad to exactly 128 bytes

            hex_str = '0x' + username_bytes.hex()

            # Execute as raw SQL (not parameterized) since we've already converted to hex

            session.execute(text(f"SET CONTEXT_INFO {hex_str}"))

        else:

            # MySQL: Use user-defined variable

            session.execute(text("SET @current_user = :username"), {"username": username})

        

        logger.debug(f"Set current user variable to: {username}")

    except Exception as e:

        logger.warning(f"Failed to set current user variable: {e}")

        # Don't raise - allow query to proceed even if variable setting fails





def get_db() -> Generator[Session, None, None]:

    """

    Dependency to get database session.

    

    Yields:

        Session: SQLAlchemy database session

    """

    db = SessionLocal()

    try:
        yield db
    except HTTPException:
        # Re-raise HTTPException (authentication/authorization errors) without logging as DB error
        raise
    except Exception as e:
        import traceback
        error_msg = str(e) if e else "Unknown error"
        error_details = traceback.format_exc()
        logger.error(f"Database session error: {error_msg}")
        if error_details and error_details.strip():
            logger.error(f"Traceback: {error_details}")

        db.rollback()

        raise

    finally:

        db.close()





def get_db_with_user(current_user=None) -> Generator[Session, None, None]:

    """

    Dependency to get database session with current user set.

    This sets the MySQL user-defined variable @current_user for trigger access.

    

    Args:

        current_user: Optional User object. If provided, sets @current_user variable.

    

    Yields:

        Session: SQLAlchemy database session with current user set

    """

    db = SessionLocal()

    try:

        # Set current user if provided

        if current_user and hasattr(current_user, 'username'):

            set_current_user(db, current_user.username)

        yield db

    except Exception as e:
        import traceback
        error_msg = str(e) if e else "Unknown error"
        error_details = traceback.format_exc()
        logger.error(f"Database session error: {error_msg}")
        if error_details and error_details.strip():
            logger.error(f"Traceback: {error_details}")

        db.rollback()

        raise

    finally:

        db.close()





def get_db_with_current_user(

    current_user: Optional['User'] = None

) -> Generator[Session, None, None]:

    """

    FastAPI dependency to get database session with current user set.

    This sets the MySQL user-defined variable @current_user for trigger access.

    

    Usage:

        db: Session = Depends(get_db_with_current_user)

        current_user: User = Depends(get_current_active_user)

        

    Or combine them:

        db: Session = Depends(lambda: get_db_with_current_user(current_user))

    

    Yields:

        Session: SQLAlchemy database session with current user set

    """

    db = SessionLocal()

    try:

        # Set current user if provided

        if current_user and hasattr(current_user, 'username'):

            set_current_user(db, current_user.username)

        yield db

    except Exception as e:
        import traceback
        error_msg = str(e) if e else "Unknown error"
        error_details = traceback.format_exc()
        logger.error(f"Database session error: {error_msg}")
        if error_details and error_details.strip():
            logger.error(f"Traceback: {error_details}")

        db.rollback()

        raise

    finally:

        db.close()





def init_database() -> None:

    """

    Initialize database tables.

    Creates all tables defined in models.

    """

    try:

        from .models import Base

        Base.metadata.create_all(bind=engine)

        logger.info("Database tables initialized successfully")

    except Exception as e:

        logger.error(f"Error initializing database: {e}")

        raise





def check_database_connection() -> bool:

    """

    Check if database connection is healthy.

    

    Returns:

        bool: True if connection is healthy, False otherwise

    """

    try:

        with engine.connect() as connection:

            # Execute a simple query to test connection

            result = connection.execute(text("SELECT 1"))

            result.fetchone()

        return True

    except SQLAlchemyError as e:

        logger.error(f"Database connection check failed: {e}")

        return False

    except Exception as e:

        logger.error(f"Unexpected error during database connection check: {e}")

        return False





def get_engine():

    """

    Get the SQLAlchemy engine.

    

    Returns:

        Engine: SQLAlchemy engine instance

    """

    return engine





def get_connection_pool_status() -> dict:

    """

    Get connection pool status for monitoring.

    

    Returns:

        dict: Connection pool statistics

    """

    try:

        pool = engine.pool

        return {

            "pool_size": pool.size(),

            "checked_in": pool.checkedin(),

            "checked_out": pool.checkedout(),

            "overflow": pool.overflow(),

            "status": "healthy" if pool.checkedin() > 0 else "warning"

        }

    except Exception as e:

        logger.error(f"Error getting connection pool status: {e}")

        return {

            "status": "error",

            "error": str(e)

        }





def get_session_local():

    """

    Get the session factory.

    

    Returns:

        sessionmaker: SQLAlchemy session factory

    """

    return SessionLocal





async def get_async_db() -> AsyncGenerator[AsyncSession, None]:

    """

    Async dependency to get database session.

    

    Yields:

        AsyncSession: SQLAlchemy async database session

    """

    async with AsyncSessionLocal() as session:

        try:

            yield session

        except Exception as e:

            logger.error(f"Async database session error: {e}")

            await session.rollback()

            raise

        finally:

            await session.close()





@asynccontextmanager

async def get_async_db_context():

    """

    Context manager for async database sessions.

    

    Yields:

        AsyncSession: SQLAlchemy async database session

    """

    async with AsyncSessionLocal() as session:

        try:

            yield session

        except Exception as e:

            logger.error(f"Async database context error: {e}")

            await session.rollback()

            raise

        finally:

            await session.close()





async def init_async_database() -> None:

    """

    Initialize async database tables.

    Creates all tables defined in models.

    """

    try:

        from .models import Base

        async with async_engine.begin() as conn:

            await conn.run_sync(Base.metadata.create_all)

        logger.info("Async database tables initialized successfully")

    except Exception as e:

        logger.error(f"Error initializing async database: {e}")

        raise





async def check_async_database_connection() -> bool:

    """

    Check if async database connection is healthy.

    

    Returns:

        bool: True if connection is healthy, False otherwise

    """

    try:

        async with async_engine.begin() as conn:

            # Execute a simple query to test connection

            result = await conn.execute(text("SELECT 1"))

            await result.fetchone()

        return True

    except SQLAlchemyError as e:

        logger.error(f"Async database connection check failed: {e}")

        return False

    except Exception as e:

        logger.error(f"Unexpected error during async database connection check: {e}")

        return False





async def get_async_connection_pool_status() -> dict:

    """

    Get async connection pool status for monitoring.

    

    Returns:

        dict: Async connection pool statistics

    """

    try:

        pool = async_engine.pool

        return {

            "pool_size": pool.size(),

            "checked_in": pool.checkedin(),

            "checked_out": pool.checkedout(),

            "overflow": pool.overflow(),

            "status": "healthy" if pool.checkedin() > 0 else "warning",

            "engine_type": "async"

        }

    except Exception as e:

        logger.error(f"Error getting async connection pool status: {e}")

        return {

            "status": "error",

            "error": str(e),

            "engine_type": "async"

        }





async def close_async_engine():

    """Close async database engine and all connections."""

    try:

        await async_engine.dispose()

        logger.info("Async database engine closed successfully")

    except Exception as e:

        logger.error(f"Error closing async database engine: {e}")





def get_async_engine():

    """

    Get the async SQLAlchemy engine.

    

    Returns:

        AsyncEngine: SQLAlchemy async engine instance

    """

    return async_engine

