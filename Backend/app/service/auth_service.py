"""
Optimized Authentication service with connection pooling and caching.
Improves performance for LDAP authentication and user management.
"""

import json
from queue import Queue, Empty
from threading import Lock
from ldap3 import Server, Connection, ALL, NTLM, SUBTREE, SIMPLE
from fastapi import HTTPException, status
from app.core.config import settings
from app.db.models import User
from sqlalchemy.orm import Session
from datetime import datetime, timezone, timedelta
from typing import Optional, Tuple, Dict, List
import logging
from sqlalchemy import func
import jwt


logger = logging.getLogger(__name__)


def escape_ldap_filter(value: str) -> str:
    """
    Escape special characters in LDAP filter strings to prevent LDAP injection.
    
    SECURITY: This function escapes LDAP special characters according to RFC 4515:
    - \ -> \5c
    - * -> \2a
    - ( -> \28
    - ) -> \29
    - \x00 -> \00
    
    Args:
        value: String to escape
        
    Returns:
        Escaped string safe for use in LDAP filters
    """
    if not value:
        return value
    
    # Escape special characters in reverse order to avoid double-escaping
    escaped = value.replace('\\', '\\5c')  # Must be first
    escaped = escaped.replace('*', '\\2a')
    escaped = escaped.replace('(', '\\28')
    escaped = escaped.replace(')', '\\29')
    escaped = escaped.replace('\x00', '\\00')  # Null byte
    
    return escaped


def validate_username(username: str) -> bool:
    """
    Validate username format to prevent LDAP injection and other attacks.
    
    SECURITY: Validates username contains only safe characters.
    Allows alphanumeric, dots, hyphens, underscores, and @ symbol.
    
    Args:
        username: Username to validate
        
    Returns:
        True if username is valid, False otherwise
    """
    if not username or len(username) == 0:
        return False
    
    # Maximum length check
    if len(username) > 100:
        return False
    
    # Allow alphanumeric, dots, hyphens, underscores, and @
    # This prevents LDAP injection characters like *, (, ), \, &, |, =
    import re
    pattern = r'^[a-zA-Z0-9._@-]+$'
    
    return bool(re.match(pattern, username))


class LDAPConnectionPool:
    """
    LDAP Connection pool for reusing connections and improving performance.
    """
    
    def __init__(self, max_connections: int = 10, connection_timeout: int = 30):
        """
        Initialize LDAP connection pool.
        
        Args:
            max_connections: Maximum number of connections in pool
            connection_timeout: Connection timeout in seconds
        """
        self.max_connections = max_connections
        self.connection_timeout = connection_timeout
        self.pool = Queue(maxsize=max_connections)
        self.lock = Lock()
        self.server = None
        self._initialize_server()
    
    def _initialize_server(self):
        """Initialize LDAP server object."""
        try:
            self.server = Server(settings.LDAP_SERVER, get_info=ALL, connect_timeout=self.connection_timeout)
            logger.info(f"LDAP server initialized: {settings.LDAP_SERVER}")
        except Exception as e:
            logger.error(f"Failed to initialize LDAP server: {e}")
            self.server = None
    
    def get_connection(self, username: str, password: str) -> Optional[Connection]:
        """
        Get LDAP connection for authentication.
        
        SECURITY: NEVER reuse authenticated connections from pool.
        Each authentication attempt MUST create a fresh connection with the provided
        credentials to ensure password validation.
        
        Args:
            username: Username for authentication
            password: Password for authentication
            
        Returns:
            LDAP Connection object or None if failed
        """
        if not self.server:
            logger.error("LDAP server not initialized")
            return None
        
        try:
            # Handle different username formats
            if '@' in username:
                user_principal = username
            else:
                user_principal = f"{username}@{settings.LDAP_DOMAIN}"
            
            # SECURITY FIX: Always create a NEW connection for each authentication attempt
            # Never reuse authenticated connections from pool, as this would bypass
            # password validation. Each login must validate credentials against LDAP.
            # 
            # The Connection with auto_bind=True will authenticate with the provided
            # username and password. If authentication fails, an exception is raised.
            conn = Connection(
                self.server,
                user=user_principal,
                password=password,
                authentication=SIMPLE,
                auto_bind=True,
                raise_exceptions=True
            )
            
            return conn
            
        except Exception as e:
            logger.error(f"Failed to get LDAP connection for {username}: {e}")
            return None
    
    def return_connection(self, conn: Connection):
        """
        Close connection after use.
        
        SECURITY: Authenticated connections are NEVER returned to pool.
        Each authentication must use a fresh connection to ensure password validation.
        
        Args:
            conn: LDAP Connection to close
        """
        # SECURITY FIX: Always close authenticated connections instead of pooling them.
        # This ensures that each login attempt validates credentials against LDAP.
        if conn:
            try:
                conn.unbind()
            except:
                pass  # Ignore errors when closing
    
    def close_all(self):
        """Close all connections in pool."""
        while not self.pool.empty():
            try:
                conn = self.pool.get_nowait()
                if conn:
                    conn.unbind()
            except Empty:
                break


class AuthService:
    """Optimized authentication service with connection pooling."""
    
    _ldap_pool = None
    
    @classmethod
    def get_ldap_pool(cls) -> LDAPConnectionPool:
        """Get or create LDAP connection pool."""
        if cls._ldap_pool is None:
            cls._ldap_pool = LDAPConnectionPool(
                max_connections=10,
                connection_timeout=settings.LDAP_TIMEOUT
            )
        return cls._ldap_pool
    
    @staticmethod
    async def authenticate_ldap(username: str, password: str) -> Tuple[bool, Dict]:
        """
        Authenticate user using LDAP.
        
        SECURITY: Authentication results are NOT cached to prevent password bypass attacks.
        Each login attempt must validate credentials against LDAP.
        
        Args:
            username: Username for authentication
            password: Password for authentication
            
        Returns:
            Tuple of (success, user_data)
        """
        # SECURITY FIX: Removed authentication caching to prevent password bypass vulnerability
        # Each login attempt must validate credentials against LDAP server
        # This ensures that password changes and account status changes are immediately effective
        
        # Perform LDAP authentication directly (no caching)
        success, user_data = await AuthService._authenticate_ldap_direct(username, password)
        
        return success, user_data
    
    @staticmethod
    async def _authenticate_ldap_direct(username: str, password: str) -> Tuple[bool, Dict]:
        """
        Direct LDAP authentication.
        
        SECURITY: Creates a fresh connection for each authentication attempt.
        The connection is created with auto_bind=True, which validates the
        username and password against LDAP. If authentication fails, an
        exception is raised.
        """
        pool = AuthService.get_ldap_pool()
        conn = None
        
        try:
            # Get a fresh connection (never reused from pool for security)
            # The connection creation with auto_bind=True will authenticate
            # with the provided username and password
            conn = pool.get_connection(username, password)
            if not conn:
                # If pool.get_connection returns None, it might be a connection issue
                # But if an exception was raised during connection, it will be caught below
                logger.warning(f"LDAP connection pool returned None for {username} - checking exception details")
                # Don't return yet - let exception handler below catch any raised exceptions
                # If no exception, then it's a real connection timeout
                raise ConnectionError("LDAP connection pool returned None - connection timeout or server unreachable")
            
            # If we get here, authentication succeeded (auto_bind=True validated credentials)
            # Now search for user details
            search_username = username.split('@')[0] if '@' in username else username
            
            # SECURITY: Escape username to prevent LDAP injection
            escaped_username = escape_ldap_filter(search_username)
            
            # Search for user details using escaped username
            search_filter = f"(&(objectClass=user)(sAMAccountName={escaped_username}))"
            success = conn.search(
                settings.LDAP_SEARCH_BASE,
                search_filter,
                attributes=['givenName', 'sn', 'department', 'mail']
            )
            
            if success and len(conn.entries) > 0:
                # Extract user data
                entry = conn.entries[0]
                user_data = {
                    'first_name': getattr(entry, 'givenName', [''])[0] if hasattr(entry, 'givenName') else '',
                    'last_name': getattr(entry, 'sn', [''])[0] if hasattr(entry, 'sn') else '',
                    'department': getattr(entry, 'department', [''])[0] if hasattr(entry, 'department') else '',
                    'email': getattr(entry, 'mail', [f"{username}@bk.rw"])[0] if hasattr(entry, 'mail') else f"{username}@bk.rw"
                }
                
                logger.info(f"LDAP authentication successful for user: {username}")
                return True, user_data
            
            logger.warning(f"LDAP user not found: {username}")
            return False, {}
            
        except Exception as e:
            # If authentication fails (wrong password), Connection creation with
            # auto_bind=True will raise an exception, which we catch here
            error_msg = str(e).lower()
            error_str = str(e)
            
            # Log the full error for debugging
            logger.debug(f"LDAP exception for {username}: {error_str}")
            
            # Check for LDAP authentication errors FIRST (before connection errors)
            # These are authentication failures, not connection issues
            # Error codes: 49=invalid credentials, 52e=logon failure, 532=account expired
            # Format examples: "data 52e", "error, data 532", "AcceptSecurityContext error, data 52e"
            # The error string contains: "LDAPInvalidCredentialsResult", "data 52e", "bindResponse"
            is_auth_error = (
                'ldapinvalidcredentialsresult' in error_msg or
                'invalidcredentials' in error_msg or
                'data 52e' in error_msg or  # Logon failure (bad password/unknown user) - MUST check this first
                'data 532' in error_msg or  # Account/password expired
                'data 49' in error_msg or  # Invalid credentials
                'error, data 52e' in error_msg or
                'error, data 532' in error_msg or
                'error, data 49' in error_msg or
                'acceptsecuritycontext error' in error_msg or  # Windows AD authentication error
                'bindresponse' in error_msg or
                'authentication failed' in error_msg
            )
            
            # Only treat as connection error if it's clearly a network/connection issue
            # AND not an authentication error
            is_connection_error = (
                not is_auth_error and (
                    'timeout' in error_msg or
                    'failed to respond' in error_msg or
                    'connection refused' in error_msg or
                    'network is unreachable' in error_msg or
                    'name or service not known' in error_msg
                )
            )
            
            if is_connection_error:
                logger.error(f"LDAP connection error for {username}: {e}")
                return False, {"connection_error": True}
            
            # Authentication errors (wrong password, expired account, etc.)
            logger.error(f"LDAP authentication failed for {username}: {e}")
            return False, {}
        finally:
            # Close connection (never return authenticated connections to pool)
            if conn:
                pool.return_connection(conn)

    @staticmethod
    async def get_or_create_user(db: Session, username: str, ldap_data: Dict) -> User:
        """Get existing user or create new one from LDAP data."""
        # Normalize username - store without domain for consistency
        normalized_username = username.split('@')[0] if '@' in username else username
        
        user = db.query(User).filter_by(username=normalized_username).first()

        if not user:
            # Create new user
            user = User(
                email=ldap_data.get('email', f"{normalized_username}@bk.rw"),
                username=normalized_username,
                first_name=ldap_data.get('first_name', ''),
                last_name=ldap_data.get('last_name', ''),
                department=ldap_data.get('department', ''),
                status='Pending'  # Default status for new users
            )
            db.add(user)
            db.commit()
            db.refresh(user)

        return user
  
    @staticmethod
    async def authenticate_user(db: Session, username: str, password: str) -> User:
        """
        Authenticate user with optimized caching and connection pooling.
        
        Args:
            db: Database session
            username: Username
            password: Password
            
        Returns:
            User object if authenticated
            
        Raises:
            HTTPException: If authentication fails
        """
        # Hardcoded test user for development/testing
        if username.lower() == "test" and password == "test":
            logger.info("Using hardcoded test user: test/test")
            normalized_username = "test"
            user = db.query(User).filter_by(username=normalized_username).first()
            
            if not user:
                # Create test user if doesn't exist
                user = User(
                    email="test@bk.rw",
                    username=normalized_username,
                    first_name="Test",
                    last_name="User",
                    department="Testing",
                    status='Active'  # Test user is always active
                )
                db.add(user)
                db.commit()
                db.refresh(user)
                logger.info(f"Created test user: {normalized_username}")
            else:
                # Ensure test user is active
                if user.status != 'Active':
                    user.status = 'Active'
                    db.commit()
                    db.refresh(user)
            
            return user
        
        try:
            # Authenticate with LDAP
            success, ldap_data = await AuthService.authenticate_ldap(username, password)
            
            if not success:
                # Check if it's a connection error vs authentication error
                if ldap_data.get("connection_error"):
                    logger.error(f"LDAP connection failed for {username}: Server may be unreachable or network issue")
                    raise HTTPException(
                        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                        detail="Authentication service is temporarily unavailable. Please check your network connection or contact system administrator."
                    )
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid credentials"
                )
            
            # Get or create user
            user = await AuthService.get_or_create_user(db, username, ldap_data)
            
            # Verify user has access (check account status)
            # This prevents pending/inactive users from obtaining tokens
            if user.status != "Active":
                if user.status == "Pending":
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Your account is pending approval. Please wait for an administrator to activate your account."
                    )
                elif user.status == "Inactive":
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Your account is pending approval. Please contact an administrator to activate your account."
                    )
                else:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Your account is pending approval. Please contact an administrator."
                    )
            
            if not user.is_active:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Your account is pending approval. Please contact an administrator."
                )
            
            # Update last signin
            await AuthService.update_last_signin(db, username)
            
            return user
            
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Authentication error for {username}: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Authentication service error"
            )

    @staticmethod
    async def update_last_signin(db: Session, username: str) -> None:
        """Update user's last signin time."""
        # Normalize username - store without domain for consistency
        normalized_username = username.split('@')[0] if '@' in username else username
        user = db.query(User).filter(User.username == normalized_username).first()
        if user:
            user.last_signin = func.now()
            db.commit()

    @staticmethod
    async def verify_user_access(user: User) -> bool:
        """Verify if user has access to the system."""
        if user.status == 'Pending':
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is pending approval. Please wait for admin confirmation."
            )
        return True

    # Removed duplicate method - using optimized version above

    @staticmethod
    def generate_token(user: User) -> str:
        """Generate a JWT token for the user."""
        try:
            # Token expiration time (24 hours)
            expiration = datetime.now(timezone.utc) + timedelta(hours=24)
            
            # Token payload
            payload = {
                "sub": user.username,
                "role": user.role,
                "department": user.department,
                "exp": expiration
            }
            
            # Generate token using JWT
            token = jwt.encode(
                payload,
                settings.SECRET_KEY,
                algorithm="HS256"
            )
            
            return token
            
        except Exception as e:
            logger.error(f"Token generation failed: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to generate authentication token"
            )

    @staticmethod
    def verify_token(token: str) -> Dict:
        """
        Verify and decode JWT token.
        """
        try:
            # Verify token signature and expiration
            payload = jwt.decode(
                token,
                settings.SECRET_KEY,
                algorithms=["HS256"]
            )
            
            return payload
        except HTTPException:
            raise
        except jwt.ExpiredSignatureError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token has expired"
            )
        except jwt.JWTError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token"
            )

    @staticmethod
    async def get_user_by_username(db: Session, username: str) -> Optional[User]:
        """Get user by username."""
        # Normalize username - remove domain if present
        normalized_username = username.split('@')[0] if '@' in username else username
        return db.query(User).filter(User.username == normalized_username).first()

    @staticmethod
    async def get_user_by_id(db: Session, user_id: int) -> Optional[User]:
        """Get user by ID."""
        return db.query(User).filter(User.id == user_id).first()

    @staticmethod
    async def get_all_users(db: Session, skip: int = 0, limit: int = 100) -> List[User]:
        """Get all users with pagination."""
        # MSSQL requires ORDER BY when using OFFSET/LIMIT
        return db.query(User).order_by(User.id).offset(skip).limit(limit).all()

    @staticmethod
    async def update_user(db: Session, user_id: int, update_data: Dict) -> Optional[User]:
        """Update user information."""
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            return None
        
        # Update user fields
        for key, value in update_data.items():
            if hasattr(user, key):
                setattr(user, key, value)
        
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    async def delete_user(db: Session, user_id: int) -> bool:
        """Delete user by ID."""
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            return False
        
        db.delete(user)
        db.commit()
        return True
  