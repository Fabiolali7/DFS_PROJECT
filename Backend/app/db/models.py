# Database modelsg

from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy import Column, Integer, String, Numeric, DateTime, Boolean, Text, ForeignKey, func
from sqlalchemy.orm import relationship
from datetime import datetime

Base = declarative_base()





class User(Base):
    """User model."""
    __tablename__ = "dfs_users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(100), unique=True, index=True, nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    first_name = Column(String(100), nullable=True)
    last_name = Column(String(100), nullable=True)
    role = Column(String(50), nullable=False, default="general")
    department = Column(String(100), nullable=True)
    status = Column(String(50), nullable=False, default="Pending")
    last_signin = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=True)

    @property
    def is_active(self) -> bool:
        """Check if user is active."""
        return self.status == "Active"

    def __repr__(self):
        return f"<User(id={self.id}, username='{self.username}', role='{self.role}')>"



# REMOVED: Customer, Instrument, Receipt, and RegCustomerDashboard models
# All data now comes from dfs_customer_dashboard table only (except dfs_users for authentication)


class DFSCustomerDashboard(Base):
    """
    Customer Dashboard model using dfs_customer_dashboard table.
    This table contains combined customer and loan/instrument data with richer information.
    Each row represents a customer-instrument combination.
    
    NOTE: Most columns are NVARCHAR in the database, but some (like Age, Gender, interest_rate)
    may be typed. We include them here when present.
    """
    
    __tablename__ = "dfs_customer_dashboard"
    
    # Primary key - using instrument_id (stored as nvarchar in DB)
    instrument_id = Column(String(255), primary_key=True, index=True, nullable=True)  # Can be NULL for inactive customers
    
    # Customer fields (all nvarchar in DB)
    customer_id = Column(String(255), nullable=True, index=True)
    first_name = Column(Text, nullable=True)
    last_name = Column(Text, nullable=True)
    date_of_birth = Column(Text, nullable=True)  # Stored as nvarchar, parse to DateTime in service
    customer_msisdn = Column(String(255), nullable=True, index=True)
    kyc_id_num = Column(String(255), nullable=True)
    kyc_id_type = Column(String(255), nullable=True)
    address_districtname = Column(Text, nullable=True)
    address_stateorprovince = Column(Text, nullable=True)
    credit_limit = Column(Text, nullable=True)  # Stored as nvarchar, convert to Numeric in service
    current_credit_limit = Column(Text, nullable=True)  # Stored as nvarchar, convert to Numeric in service
    
    # Instrument/Loan fields (all nvarchar in DB)
    instrument_type = Column(Text, nullable=True)
    product_id = Column(String(255), nullable=True)
    instrument_msisdn = Column(String(255), nullable=True)
    instrument_status = Column(String(255), nullable=True)
    duration = Column(Text, nullable=True)  # Stored as nvarchar, convert to Integer in service
    limit_used = Column(Text, nullable=True)  # Stored as nvarchar, convert to Numeric in service
    disbursement_date = Column(Text, nullable=True)  # Stored as nvarchar, parse to DateTime in service
    repayment_date = Column(Text, nullable=True)  # Stored as nvarchar, parse to DateTime in service
    loan_balance = Column(Text, nullable=True)  # Stored as nvarchar, convert to Numeric in service
    instrument_number = Column(String(255), nullable=True)
    arrears_at = Column(Text, nullable=True)  # Stored as nvarchar, parse to DateTime in service
    last_receipt_status = Column(String(255), nullable=True)
    receipted_at = Column(Text, nullable=True)  # Stored as nvarchar, parse to DateTime in service
    paid_loan = Column(Text, nullable=True)  # Stored as nvarchar, convert to Numeric in service
    last_trxn_type = Column(String(255), nullable=True)
    last_action = Column(String(255), nullable=True)
    payment_scenario = Column(String(255), nullable=True)

    # Newly added typed/enriched columns (if present in DB)
    Age = Column(Integer, nullable=True)
    Gender = Column(String(10), nullable=True)
    interest_rate = Column(Numeric(10, 6), nullable=True)
    
    def __repr__(self):
        return f"<DFSCustomerDashboard(instrument_id='{self.instrument_id}', customer_id='{self.customer_id}')>"
