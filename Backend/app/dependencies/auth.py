"""
Authentication dependencies for FastAPI.
Provides dependency injection for authentication and authorization.
"""

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime

from app.db.connection import get_db
from app.db.models import User
from app.service.auth_service import AuthService
from app.schemas import TokenData

# HTTP Bearer token security scheme
security = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
) -> User:
    """Get current authenticated user from JWT token."""
    try:
        # Verify token
        payload = AuthService.verify_token(credentials.credentials)
        
        # Get user from database
        username = payload.get("sub")
        if username is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token payload"
            )
        
        user = await AuthService.get_user_by_username(db, username)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found"
            )
        
        # Check if user is active (boolean flag)
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is inactive"
            )
        
        # Check account status - only Active users can access resources
        if user.status != "Active":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"User account is {user.status}. Only active accounts can access system resources."
            )
        
        return user
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials"
        )


async def get_current_active_user(
    current_user: User = Depends(get_current_user)
) -> User:
    """Get current active user."""
    if current_user.status != "Active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is not active"
        )
    return current_user


async def get_current_admin_user(
    current_user: User = Depends(get_current_active_user)
) -> User:
    """Get current admin user."""
    user_role = (current_user.role or "").lower()
    if user_role not in ["admin", "manager", "general"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )
    return current_user


async def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db)
) -> Optional[User]:
    """Get current user if authenticated, otherwise return None."""
    if not credentials:
        return None
    
    try:
        payload = AuthService.verify_token(credentials.credentials)
        username = payload.get("sub")
        if username:
            user = await AuthService.get_user_by_username(db, username)
            # Only return user if they are active and have Active status
            if user and user.is_active and user.status == "Active":
                return user
    except:
        pass
    
    return None


def require_roles(*allowed_roles: str):
    """Create a dependency that requires specific roles."""
    async def role_checker(current_user: User = Depends(get_current_active_user)) -> User:
        user_role = (current_user.role or "").lower()
        allowed_roles_lower = [role.lower() for role in allowed_roles]
        if user_role not in allowed_roles_lower:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required roles: {', '.join(allowed_roles)}"
            )
        return current_user
    
    return role_checker


def require_departments(*allowed_departments: str):
    """Create a dependency that requires specific departments."""
    async def department_checker(current_user: User = Depends(get_current_active_user)) -> User:
        if current_user.department not in allowed_departments:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required departments: {', '.join(allowed_departments)}"
            )
        return current_user
    
    return department_checker
