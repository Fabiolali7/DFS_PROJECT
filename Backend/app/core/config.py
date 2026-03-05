"""
Configuration settings for the DFS Monitoring System.
Handles environment variables and application settings.
"""

import os
from typing import Optional
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings."""
    
    # Application settings
    APP_NAME: str = "DFS Monitoring System"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True
    
    # Database settings
    # IMPORTANT: never hardcode credentials in git. Provide DATABASE_URL via env or Backend/.env.
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "mssql+pyodbc://<user>:<password>@<host>:1433/<db>?driver=ODBC+Driver+17+for+SQL+Server",
    )
    
   # Redis settings
    REDIS_URL: str = "redis://localhost:6379/0"
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379
    REDIS_DB: int = 0
    REDIS_PASSWORD: Optional[str] = None
    
    # Cache TTL settings (in seconds)
    CACHE_TTL_HIGH_CONFIDENCE_RECOMMENDATIONS: int = 57600  # 16 hours
    CACHE_TTL_SEARCH_RESULTS: int = 28800  # 8 hours
    
    # Cache/Redis toggle
    REDIS_ENABLED: bool = False
    
    # JWT settings
    SECRET_KEY: str = os.getenv("SECRET_KEY", "")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours
    
    # LDAP settings
    LDAP_SERVER: str = os.getenv("LDAP_SERVER", "")
    LDAP_DOMAIN: str = os.getenv("LDAP_DOMAIN", "")
    LDAP_USER: str = os.getenv("LDAP_USER", "")
    LDAP_PASSWORD: str = os.getenv("LDAP_PASSWORD", "")
    LDAP_TIMEOUT: int = 10
    LDAP_SEARCH_BASE: str = os.getenv("LDAP_SEARCH_BASE", "")
    
    # CORS settings
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3003,http://127.0.0.1:3003"
    
    @property
    def cors_origins(self) -> list[str]:
        """Get CORS origins as a list."""
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",")]
    
    # Logging settings
    LOG_LEVEL: str = "INFO"
    LOG_FILE: str = "dfs_monitoring_system.log"
    
    class Config:
        env_file = ".env"
        case_sensitive = True


# Global settings instance
settings = Settings()
