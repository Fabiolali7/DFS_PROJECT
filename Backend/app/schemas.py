# Database schema definitions
from pydantic import BaseModel, Field
from typing import Optional, List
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
    is_active_recent: Optional[bool] = None  # limit_used > 0 and disbursement_date within last 180 days
    is_partial_repayment: Optional[bool] = None  # scenario: open AND duration*interest_rate != loan_balance
    is_full_repayment: Optional[bool] = None  # scenario: loan_balance == 0 and limit_used > 0
    age: Optional[int] = None
    loans_taken: Optional[int] = None
    total_limit_used: Optional[float] = None
    in_arrears: Optional[bool] = None
    payment_scenario: Optional[str] = None
    payment_scenarios: Optional[List[str]] = None
    latest_disbursement_at: Optional[str] = None
    latest_repayment_at: Optional[str] = None
    last_disbursement_amount: Optional[float] = None
    open_loan_balance: Optional[float] = None
    arrears_loan_balance: Optional[float] = None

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
    instrument_number: Optional[str] = None  # Instrument number from database
    fees: Optional[float] = None
    repaid_amount: Optional[float] = None
    is_rolled_over: Optional[bool] = None
    is_repeat: Optional[bool] = None
    receipted_at: Optional[str] = None  # ISO string format - when payment was received
    credit_limit: Optional[float] = None  # Total credit limit for this loan/instrument
    current_credit_limit: Optional[float] = None  # Current/remaining credit limit
    customer_msisdn: Optional[str] = None  # Customer phone number
    payment_scenario: Optional[str] = None

    class Config:
        from_attributes = True


# REMOVED: Receipt schemas - all data comes from dfs_customer_dashboard table
# Receipt information is available in DFSCustomerDashboard fields: receipted_at, last_receipt_status, paid_loan

    class Config:
        from_attributes = True


# RegCustomerDashboard Schemas (Combined Customer + Loan data)
class DashboardRecordBase(BaseModel):
    """Base dashboard record schema."""
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None
    customer_open_date: Optional[str] = None  # ISO string format
    customer_gender: Optional[str] = None
    date_of_birth: Optional[str] = None  # ISO string format
    customer_status: Optional[str] = None
    application_date: Optional[str] = None  # ISO string format
    loan_application_id: Optional[str] = None
    applied_amount_lcy: Optional[float] = None
    approved_amount_lcy: Optional[float] = None
    contract_id: Optional[str] = None
    start_date: Optional[str] = None  # ISO string format
    maturity_date: Optional[str] = None  # ISO string format
    principal_amount_lcy: Optional[float] = None
    interest_amount_lcy: Optional[float] = None
    current_disbursed_amt: Optional[float] = None
    previous_disbursed_amt: Optional[float] = None
    first_payment_date: Optional[str] = None  # ISO string format


class DashboardRecordResponse(DashboardRecordBase):
    """Dashboard record response schema."""
    contract_id: str  # Primary key
    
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

