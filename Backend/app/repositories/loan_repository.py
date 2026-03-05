"""
Repository for loan/instrument data access operations.
DEPRECATED: This repository uses the old Instrument and Receipt models.
All data should now come from dfs_customer_dashboard table via DashboardRepository.
This file is kept for reference but should not be used.
"""

from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, func
from datetime import datetime
# DEPRECATED: Instrument and Receipt models removed - use DFSCustomerDashboard instead
# from app.db.models import Instrument, Receipt
from .base_repository import BaseRepository

# Placeholders to prevent import errors - this repository should not be used
class Instrument:
    pass
class Receipt:
    pass


class LoanRepository(BaseRepository[Instrument]):
    """
    Repository for loan-related database operations.
    
    Provides optimized queries for read-heavy dashboard operations.
    """
    
    def __init__(self, db: Session):
        super().__init__(Instrument, db)
    
    def get_by_instrument_id(self, instrument_id: int) -> Optional[Instrument]:
        """
        Get loan by instrument_id.
        
        Args:
            instrument_id: Instrument ID
            
        Returns:
            Instrument instance or None
        """
        return self.db.query(Instrument).filter(
            Instrument.instrument_id == instrument_id
        ).first()
    
    def get_by_customer_id(
        self,
        customer_id: str,
        skip: int = 0,
        limit: int = 100
    ) -> List[Instrument]:
        """
        Get all loans for a specific customer.
        
        Args:
            customer_id: Customer ID
            skip: Number of records to skip
            limit: Maximum number of records to return
            
        Returns:
            List of loans for the customer
        """
        return self.db.query(Instrument).filter(
            Instrument.customer_id == customer_id
        ).order_by(Instrument.disbursed_at.desc()).offset(skip).limit(limit).all()
    
    def get_by_filters(
        self,
        filters: Dict[str, Any],
        skip: int = 0,
        limit: int = 100,
        order_by: Optional[str] = None
    ) -> List[Instrument]:
        """
        Get loans with advanced filtering.
        
        Args:
            filters: Dictionary of filters
            skip: Number of records to skip
            limit: Maximum number of records to return
            order_by: Field name to order by
            
        Returns:
            List of matching loans
        """
        from datetime import date
        from app.db.models import Customer
        
        query = self.db.query(Instrument)
        
        # Apply filters
        if filters.get("customer_id"):
            query = query.filter(Instrument.customer_id == filters["customer_id"])
        
        if filters.get("status"):
            status_lower = filters["status"].lower()
            query = query.filter(Instrument.status.ilike(f"%{status_lower}%"))
        
        if filters.get("type"):
            query = query.filter(Instrument.type == filters["type"])
        
        if filters.get("date_from"):
            query = query.filter(Instrument.disbursed_at >= filters["date_from"])
        
        if filters.get("date_to"):
            query = query.filter(Instrument.disbursed_at <= filters["date_to"])
        
        if filters.get("amount_min"):
            query = query.filter(Instrument.amount >= filters["amount_min"])
        
        if filters.get("amount_max"):
            query = query.filter(Instrument.amount <= filters["amount_max"])
        
        # Gender filtering - Instrument model has customer_gender field
        if filters.get("gender"):
            query = query.filter(Instrument.customer_gender == filters["gender"])
        
        # Age filtering - use precomputed customer_age or customer_age_group if available
        if filters.get("age_min") is not None or filters.get("age_max") is not None:
            age_min = filters.get("age_min")
            age_max = filters.get("age_max")
            
            # Prefer using customer_age if available (from augmented view or base table)
            if hasattr(Instrument, 'customer_age') and Instrument.customer_age is not None:
                if age_min is not None:
                    query = query.filter(Instrument.customer_age >= age_min)
                if age_max is not None:
                    query = query.filter(Instrument.customer_age <= age_max)
            # Note: If customer_age is not available, we can't filter by age at repository level
        
        # is_repeat filtering - use precomputed column from augmented view
        if filters.get("is_repeat") is not None:
            if hasattr(Instrument, 'is_repeat'):
                # Use precomputed is_repeat column (boolean in SQLAlchemy, but stored as 1/0 in SQL)
                # SQL Server stores boolean as bit (0/1), SQLAlchemy maps it to True/False
                is_repeat_value = bool(filters["is_repeat"])
                query = query.filter(Instrument.is_repeat == is_repeat_value)
            # Otherwise, filtering will be done in service layer
        
        # Apply ordering
        if order_by:
            order_attr = getattr(Instrument, order_by, None)
            if order_attr is not None:
                query = query.order_by(order_attr)
        else:
            # Default ordering by disbursed_at descending
            query = query.order_by(Instrument.disbursed_at.desc())
        
        return query.offset(skip).limit(limit).all()
    
    def get_receipt_for_loan(self, loan_id: int) -> Optional[Receipt]:
        """
        Get receipt for a specific loan.
        
        Args:
            loan_id: Loan/Instrument ID
            
        Returns:
            Receipt instance or None
        """
        return self.db.query(Receipt).filter(
            Receipt.loan_id == loan_id
        ).first()
    
    def get_statistics(self) -> Dict[str, Any]:
        """
        Get loan statistics for dashboard.
        
        Returns:
            Dictionary with loan statistics
        """
        total = self.db.query(func.count(Instrument.instrument_id)).scalar() or 0
        
        open_loans = self.db.query(func.count(Instrument.instrument_id)).filter(
            Instrument.status.ilike("%open%")
        ).scalar() or 0
        
        closed_loans = self.db.query(func.count(Instrument.instrument_id)).filter(
            Instrument.status.ilike("%closed%")
        ).scalar() or 0
        
        total_amount = self.db.query(func.sum(Instrument.amount)).scalar() or 0
        total_balance = self.db.query(func.sum(Instrument.balance)).scalar() or 0
        
        return {
            "total_loans": total,
            "open_loans": open_loans,
            "closed_loans": closed_loans,
            "defaulted_loans": total - open_loans - closed_loans,
            "total_amount": float(total_amount),
            "total_balance": float(total_balance),
            "total_repaid": float(total_amount - total_balance) if total_amount else 0.0
        }
    
    def get_customer_loan_count(self, customer_id: str) -> int:
        """
        Get count of loans for a customer (for repeat loan detection).
        
        Args:
            customer_id: Customer ID
            
        Returns:
            Number of loans for the customer
        """
        return self.db.query(func.count(Instrument.instrument_id)).filter(
            Instrument.customer_id == customer_id
        ).scalar() or 0

