# Database schema definitions
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from enum import Enum


# Customer Schemas
class CustomerBase(BaseModel):
    """Base customer schema."""
    gender: Optional[str] = None
    msisdn: Optional[str] = None
    last_name: Optional[str] = None
    first_name: Optional[str] = None
    date_of_birth: Optional[str] = None  # ISO string format
    nationality: Optional[str] = None
    credit_limit: Optional[float] = None
    current_credit_limit: Optional[float] = None
    status: Optional[int] = None


class CustomerResponse(CustomerBase):
    """Customer response schema."""
    id: int
    customer_id: Optional[str] = None
    created_at: Optional[str] = None  # ISO string format
    is_eligible: Optional[bool] = None
    is_active: Optional[bool] = None
    age: Optional[int] = None

    class Config:
        from_attributes = True


# Loan/Instrument Schemas
class LoanBase(BaseModel):
    """Base loan schema."""
    type: Optional[str] = None
    customer_id: Optional[str] = None
    amount: Optional[float] = None
    duration: Optional[int] = None
    duration_unit: Optional[str] = None
    status: Optional[str] = None
    disbursed_at: Optional[str] = None  # ISO string format
    initially_due_at: Optional[str] = None  # ISO string format
    balance: Optional[float] = None


class LoanResponse(LoanBase):
    """Loan response schema."""
    instrument_id: int
    fees: Optional[float] = None
    repaid_amount: Optional[float] = None
    is_rolled_over: Optional[bool] = None
    is_repeat: Optional[bool] = None

    class Config:
        from_attributes = True


# Receipt Schemas
class ReceiptBase(BaseModel):
    """Base receipt schema."""
    receipt_number: Optional[str] = None
    receipt_amount: Optional[float] = None
    receipt_created_timestamp: Optional[datetime] = None


class ReceiptResponse(ReceiptBase):
    """Receipt response schema."""
    loan_id: int
    instrument_id: Optional[int] = None
    amount: Optional[float] = None
    created_at: Optional[datetime] = None
    action: Optional[str] = None

    class Config:
        from_attributes = True


# Authentication Schemas
class UserRole(str, Enum):
    """User role enumeration."""
    admin = "admin"
    manager = "manager"
    general = "general"


class UserStatus(str, Enum):
    """User status enumeration."""
    Active = "Active"
    Pending = "Pending"
    Inactive = "Inactive"
    Suspended = "Suspended"


class LoginRequest(BaseModel):
    """Login request schema."""
    username: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=1)


class UserResponse(BaseModel):
    """User response schema."""
    id: int
    username: str
    email: str
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    role: str
    department: Optional[str] = None
    status: str
    last_signin: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class LoginResponse(BaseModel):
    """Login response schema."""
    access_token: str
    token_type: str
    user: UserResponse
    expires_in: int


class UserCreateRequest(BaseModel):
    """User creation request schema."""
    username: str = Field(..., min_length=1, max_length=100)
    email: str = Field(..., max_length=255)
    first_name: Optional[str] = Field(None, max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)
    role: UserRole
    department: Optional[str] = Field(None, max_length=100)


class UserUpdateRequest(BaseModel):
    """User update request schema."""
    first_name: Optional[str] = Field(None, max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)
    role: Optional[UserRole] = None
    department: Optional[str] = Field(None, max_length=100)
    status: Optional[UserStatus] = None


class AuthErrorResponse(BaseModel):
    """Authentication error response schema."""
    detail: str


class TokenData(BaseModel):
    """Token data schema."""
    username: Optional[str] = None
    role: Optional[str] = None
    department: Optional[str] = None

