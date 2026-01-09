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
    DATABASE_URL: str = "mssql+pyodbc://bk-pay:b9{OwX/^1[^8{rKs@10.24.37.99:1433/mtn_bok_dev1?driver=ODBC+Driver+17+for+SQL+Server"
    
   # Redis settings
    REDIS_URL: str = "redis://localhost:6379/0"
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379
    REDIS_DB: int = 0
    REDIS_PASSWORD: Optional[str] = None
    
    # Cache TTL settings (in seconds)
    CACHE_TTL_HIGH_CONFIDENCE_RECOMMENDATIONS: int = 57600  # 16 hours
    CACHE_TTL_SEARCH_RESULTS: int = 28800  # 8 hours
    
    # JWT settings
    SECRET_KEY: str = "your-secret-key-change-this-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours
    
    # LDAP settings
    LDAP_SERVER: str = "10.102.148.3"
    LDAP_DOMAIN: str = "bk.local"
    LDAP_USER: str = 'datamanagementai'
    LDAP_PASSWORD: str = "Kigali2024@"
    LDAP_TIMEOUT: int = 10
    LDAP_SEARCH_BASE: str = 'DC=bk,DC=local'
    
    # CORS settings
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001"
    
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
