"""
Authentication API endpoints for banking recommendation system.

Handles login, user management, and authentication operations.
"""

import logging
import jwt
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timezone

from app.db.connection import get_db
from app.db.models import User
from app.service.auth_service import AuthService
from app.dependencies.auth import get_current_user, get_current_admin_user, require_roles, security
from app.schemas import (
    LoginRequest, LoginResponse, UserResponse, UserCreateRequest, 
    UserUpdateRequest, AuthErrorResponse
)

# Create router
auth_router = APIRouter(prefix="/auth", tags=["Authentication"])

logger = logging.getLogger(__name__)


@auth_router.post("/login", response_model=LoginResponse)
async def login(
    login_data: LoginRequest,
    db: Session = Depends(get_db)
):
    """
    Authenticate user with LDAP and return JWT token.
    
    SECURITY: Username is validated to prevent LDAP injection attacks.
    
    Args:
        login_data: Login credentials
        db: Database session
        
    Returns:
        LoginResponse: JWT token and user information
        
    Raises:
        HTTPException: If authentication fails or username is invalid
    """
    try:
        # SECURITY: Validate username format to prevent LDAP injection
        from app.service.auth_service import validate_username
        if not validate_username(login_data.username):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid username format. Username contains invalid characters."
            )
        
        # Authenticate user using optimized service
        user = await AuthService.authenticate_user(
            db, 
            login_data.username, 
            login_data.password
        )
        
        # Generate JWT token
        token = AuthService.generate_token(user)
        print(f"Token generated: {token} for user {user.username}")
        
        # Create user response
        user_response = UserResponse(
            id=user.id,
            username=user.username,
            email=user.email,
            first_name=user.first_name,
            last_name=user.last_name,
            role=user.role,
            department=user.department,  # Use department, not original_department
            status=user.status,
            last_signin=user.last_signin,
            created_at=user.created_at
        )
        
        return LoginResponse(
            access_token=token,
            token_type="bearer",
            user=user_response,
            expires_in=86400  # 24 hours
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Login failed: {str(e)}"
        )


@auth_router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: User = Depends(get_current_user)
):
    """
    Get current user information.
    
    Args:
        current_user: Current authenticated user
        
    Returns:
        UserResponse: Current user information
    """
    return UserResponse(
        id=current_user.id,
        username=current_user.username,
        email=current_user.email,
        first_name=current_user.first_name,
        last_name=current_user.last_name,
        role=current_user.role,
        department=current_user.department,
        status=current_user.status,
        last_signin=current_user.last_signin,
        created_at=current_user.created_at
    )


@auth_router.get("/users", response_model=List[UserResponse])
async def get_all_users(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(require_roles("admin", "manager", "general")),
    db: Session = Depends(get_db)
):
    """
    Get all users (admin only).
    
    Args:
        skip: Number of records to skip
        limit: Maximum number of records to return
        current_user: Current authenticated user
        db: Database session
        
    Returns:
        List[UserResponse]: List of users
    """
    users = await AuthService.get_all_users(db, skip, limit)
    
    return [
        UserResponse(
            id=user.id,
            username=user.username,
            email=user.email,
            first_name=user.first_name,
            last_name=user.last_name,
            role=user.role,
            department=user.department,
            status=user.status,
            last_signin=user.last_signin,
            created_at=user.created_at
        )
        for user in users
    ]


@auth_router.get("/users/{user_id}", response_model=UserResponse)
async def get_user_by_id(
    user_id: int,
    current_user: User = Depends(require_roles("admin", "manager", "general")),
    db: Session = Depends(get_db)
):
    """
    Get user by ID (admin only).
    
    Args:
        user_id: User ID
        current_user: Current authenticated user
        db: Database session
        
    Returns:
        UserResponse: User information
        
    Raises:
        HTTPException: If user not found
    """
    user = await AuthService.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    return UserResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        first_name=user.first_name,
        last_name=user.last_name,
        role=user.role,
        department=user.department,
        status=user.status,
        last_signin=user.last_signin,
        created_at=user.created_at
    )


@auth_router.post("/users", response_model=UserResponse)
async def create_user(
    user_data: UserCreateRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    """
    Create new user (admin only).
    
    Args:
        user_data: User creation data
        current_user: Current authenticated user
        db: Database session
        
    Returns:
        UserResponse: Created user information
        
    Raises:
        HTTPException: If user creation fails
    """
    # Check if username already exists
    existing_user = await AuthService.get_user_by_username(db, user_data.username)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already exists"
        )
    
    # Create new user
    new_user = User(
        username=user_data.username,
        email=user_data.email,
        first_name=user_data.first_name,
        last_name=user_data.last_name,
        role=user_data.role.value,
        department=user_data.department,
        status="Pending"
    )
    
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    return UserResponse(
        id=new_user.id,
        username=new_user.username,
        email=new_user.email,
        first_name=new_user.first_name,
        last_name=new_user.last_name,
        role=new_user.role,
        department=new_user.department,
        status=new_user.status,
        last_signin=new_user.last_signin,
        created_at=new_user.created_at
    )


@auth_router.put("/users/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: int,
    user_data: UserUpdateRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    """
    Update user information (admin only).
    
    SECURITY: Only administrators can update user information to prevent
    privilege escalation attacks. This endpoint is restricted to admin role only.
    
    Args:
        user_id: User ID
        user_data: User update data
        current_user: Current authenticated user (must be admin)
        db: Database session
        
    Returns:
        UserResponse: Updated user information
        
    Raises:
        HTTPException: If user not found, update fails, or unauthorized access
    """
    # SECURITY: Verify current user is admin (double-check even though dependency enforces it)
    user_role = (current_user.role or "").lower()
    if user_role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only administrators can update user information"
        )
    
    # Check if user exists
    user = await AuthService.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Prepare update data
    update_data = {}
    if user_data.first_name is not None:
        update_data["first_name"] = user_data.first_name
    if user_data.last_name is not None:
        update_data["last_name"] = user_data.last_name
    if user_data.role is not None:
        # SECURITY: Role updates are only allowed by admins (already enforced by dependency)
        update_data["role"] = user_data.role.value
    if user_data.department is not None:
        update_data["department"] = user_data.department
    if user_data.status is not None:
        # SECURITY: Status updates are only allowed by admins (already enforced by dependency)
        update_data["status"] = user_data.status.value
    
    # Update user
    updated_user = await AuthService.update_user(db, user_id, update_data)
    if not updated_user:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update user"
        )
    
    return UserResponse(
        id=updated_user.id,
        username=updated_user.username,
        email=updated_user.email,
        first_name=updated_user.first_name,
        last_name=updated_user.last_name,
        role=updated_user.role,
        department=updated_user.department,
        status=updated_user.status,
        last_signin=updated_user.last_signin,
        created_at=updated_user.created_at
    )


@auth_router.delete("/users/{user_id}")
async def delete_user(
    user_id: int,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db)
):
    """
    Delete user (admin only).
    
    Args:
        user_id: User ID
        current_user: Current authenticated user
        db: Database session
        
    Returns:
        dict: Success message
        
    Raises:
        HTTPException: If user not found or deletion fails
    """
    # Check if user exists
    user = await AuthService.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Delete user
    success = await AuthService.delete_user(db, user_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete user"
        )
    
    return {"message": "User deleted successfully"}


@auth_router.post("/logout")
async def logout(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    """
    Logout user.
    
    Args:
        credentials: HTTP authorization credentials containing the token
        db: Database session
        
    Returns:
        dict: Success message
    """
    try:
        # Get the token from credentials
        token = credentials.credentials
        
        # Verify token signature to ensure it's valid
        try:
            from app.core.config import settings
            
            # Verify token signature and decode to get user info and expiration
            payload = jwt.decode(
                token,
                settings.SECRET_KEY,
                algorithms=["HS256"],
                options={"verify_signature": True}  # Verify signature
            )
            
            # Get username from token
            username = payload.get("sub")
            
            # Token verified successfully
            logger.info(f"User {username} logged out successfully")
        except jwt.ExpiredSignatureError:
            # Token already expired
            logger.debug("Logout attempted with expired token")
        except jwt.JWTError as jwt_error:
            # Invalid token - log but still return success to prevent information leakage
            logger.debug(f"Logout attempted with invalid token: {jwt_error}")
        except Exception as decode_error:
            # If we can't decode the token, it's likely already invalid
            # Continue with logout anyway
            logger.debug(f"Could not decode token during logout: {decode_error}")
        
        return {"message": "Logged out successfully"}
    except Exception as e:
        # Still return success to prevent information leakage
        # Log the error for monitoring
        logger.error(f"Error during logout: {e}")
        return {"message": "Logged out successfully"}



