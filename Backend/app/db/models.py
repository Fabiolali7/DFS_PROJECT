# Database models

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



class Customer(Base):
    """
    Customer model using augmented view with precomputed columns.
    """
    
    __tablename__ = "customers_view_augmented"  # Change to "customers_view_augmented" after SQL setup
    
    id = Column(Integer, primary_key=True, index=True)
    gender = Column(String(50), nullable=True)
    msisdn = Column(String(20), nullable=True, index=True)
    last_name = Column(String(100), nullable=True)
    first_name = Column(String(100), nullable=True)
    kyc_id_num = Column(String(50), nullable=True)
    kyc_id_type = Column(String(50), nullable=True)
    customer_id = Column(String(50), nullable=True, index=True)
    date_of_birth = Column(DateTime, nullable=True)
    title = Column(String(50), nullable=True)
    country_of_birth = Column(String(100), nullable=True)
    nationality = Column(String(100), nullable=True)
    address_country = Column(String(100), nullable=True)
    address_street1 = Column(String(255), nullable=True)
    address_street2 = Column(String(255), nullable=True)
    address_cellname = Column(String(100), nullable=True)
    address_placename = Column(String(100), nullable=True)
    address_sectorname = Column(String(100), nullable=True)
    address_districtname = Column(String(100), nullable=True)
    address_emailaddress = Column(String(255), nullable=True)
    address_stateorprovince = Column(String(100), nullable=True)
    credit_limit = Column(Numeric(18, 2), nullable=True)
    current_credit_limit = Column(Numeric(18, 2), nullable=True)
    created_at = Column(DateTime, nullable=True, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=True, onupdate=datetime.utcnow)
    status = Column(Integer, nullable=True)
    etl_created_at = Column(DateTime, nullable=True)
    etl_updated_at = Column(DateTime, nullable=True)
    
    # Precomputed columns (available when using customers_view_augmented)
    age = Column(Integer, nullable=True)  # Precomputed age from date_of_birth
    age_group = Column(String(10), nullable=True)  # Precomputed age group (18-25, 26-35, etc.)
    is_eligible = Column(Boolean, nullable=True)  # Precomputed eligibility flag
    is_active = Column(Boolean, nullable=True)  # Precomputed active status flag
    full_name = Column(String(201), nullable=True)  # Precomputed full name
    
    # Relationships
    # Note: primaryjoin is required since views don't support foreign key constraints
    instruments = relationship(
        "Instrument", 
        back_populates="customer",
        primaryjoin="Customer.customer_id == Instrument.customer_id",
        foreign_keys="Instrument.customer_id"
    )
    receipts = relationship(
        "Receipt", 
        back_populates="customer",
        primaryjoin="Customer.customer_id == Receipt.customer_id",
        foreign_keys="Receipt.customer_id"
    )


class Instrument(Base):
    """
    Instrument (Loan) model using augmented view with precomputed columns.
    """
    
    __tablename__ = "instruments_view_augmented"  # Change to "instruments_view_augmented" after SQL setup
    
    instrument_id = Column(Integer, primary_key=True, index=True)
    type = Column(String(50), nullable=True)
    customer_id = Column(String(50), nullable=True, index=True)  # Foreign key removed - views don't support FK constraints
    lifecycle_id = Column(String(50), nullable=True)
    msisdn = Column(String(20), nullable=True, index=True)
    status = Column(String(50), nullable=True)
    amount = Column(Numeric(18, 2), nullable=True)
    duration = Column(Integer, nullable=True)
    duration_unit = Column(String(50), nullable=True)
    disbursement_reference = Column(String(100), nullable=True)
    disbursed_at = Column(DateTime, nullable=True)
    initially_due_at = Column(DateTime, nullable=True)
    balance = Column(Numeric(18, 2), nullable=True)
    instrument_number = Column(String(100), nullable=True)
    closed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=True, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=True, onupdate=datetime.utcnow)
    external_loan_id = Column(String(100), nullable=True)
    customer_profile_id = Column(String(50), nullable=True)
    customer_age = Column(Integer, nullable=True)
    customer_gender = Column(String(50), nullable=True)
    customer_first_name = Column(String(100), nullable=True)
    customer_last_name = Column(String(100), nullable=True)
    credit_limit_at_disbursement = Column(Numeric(18, 2), nullable=True)
    customer_national_id = Column(String(50), nullable=True)
    partner_id = Column(String(50), nullable=True)
    account_type = Column(String(50), nullable=True)
    created_at_profile = Column(DateTime, nullable=True)
    credit_limit_updated_at = Column(DateTime, nullable=True)
    co_activated = Column(Boolean, nullable=True)
    date_of_birth = Column(DateTime, nullable=True)
    tickler_created_date = Column(DateTime, nullable=True)
    root_account_activation_date = Column(DateTime, nullable=True)
    last_involnsusp_date = Column(DateTime, nullable=True)
    payload = Column(Text, nullable=True)
    etl_created_at = Column(DateTime, nullable=True)
    etl_updated_at = Column(DateTime, nullable=True)
    
    # Precomputed columns (available when using instruments_view_augmented)
    is_repeat = Column(Boolean, nullable=True)  # Precomputed repeat loan flag
    is_first_time = Column(Boolean, nullable=True)  # Precomputed first-time loan flag
    loan_sequence_number = Column(Integer, nullable=True)  # Sequential loan number for customer
    total_loans_for_customer = Column(Integer, nullable=True)  # Total loans for customer
    customer_age_group = Column(String(10), nullable=True)  # Precomputed age group
    days_since_disbursement = Column(Integer, nullable=True)  # Days since loan disbursed
    days_until_due = Column(Integer, nullable=True)  # Days until loan due
    is_overdue = Column(Boolean, nullable=True)  # Precomputed overdue flag
    repayment_percentage = Column(Numeric(5, 2), nullable=True)  # Percentage repaid
    customer_full_name = Column(String(201), nullable=True)  # Precomputed customer full name
    
    # Relationships
    # Note: primaryjoin is required since views don't support foreign key constraints
    customer = relationship(
        "Customer", 
        back_populates="instruments",
        primaryjoin="Instrument.customer_id == Customer.customer_id",
        foreign_keys=[customer_id]
    )
    receipts = relationship(
        "Receipt", 
        back_populates="instrument",
        primaryjoin="Instrument.instrument_id == Receipt.loan_id",
        foreign_keys="Receipt.loan_id"
    )


class Receipt(Base):
    """This view contains records of all receipts created against a loan in LMS"""
    
    __tablename__ = "receipts"
    
    loan_id = Column(Integer, primary_key=True, index=True)  # Foreign key removed - views don't support FK constraints
    msisdn = Column(String(20), nullable=True, index=True)
    customer_id = Column(String(50), nullable=True, index=True)  # Foreign key removed - views don't support FK constraints
    account_number = Column(String(50), nullable=True)
    receipt_created_timestamp = Column(DateTime, nullable=True)
    receipt_number = Column(String(100), nullable=True, unique=True)
    receipt_status = Column(String(50), nullable=True)
    applied_timestamp = Column(DateTime, nullable=True)
    receipt_amount = Column(Numeric(18, 2), nullable=True)
    principal_paid = Column(Numeric(18, 2), nullable=True)
    facilitation_fee_paid = Column(Numeric(18, 2), nullable=True)
    daily_fee_paid = Column(Numeric(18, 2), nullable=True)
    penalty_fee_paid = Column(Numeric(18, 2), nullable=True)
    rollover_fee_paid = Column(Numeric(18, 2), nullable=True)
    etl_created_at = Column(DateTime, nullable=True)
    etl_updated_at = Column(DateTime, nullable=True)
    
    # Relationships
    # Note: primaryjoin is required since views don't support foreign key constraints
    customer = relationship(
        "Customer", 
        back_populates="receipts",
        primaryjoin="Receipt.customer_id == Customer.customer_id",
        foreign_keys=[customer_id]
    )
    instrument = relationship(
        "Instrument", 
        back_populates="receipts",
        primaryjoin="Receipt.loan_id == Instrument.instrument_id",
        foreign_keys=[loan_id]
    )
