"""
Service for loan/instrument business logic.
DEPRECATED: This service uses the old LoanRepository from instruments_view_augmented and receipts tables.
All data should now come from dfs_customer_dashboard table via DashboardService.
This file is kept for reference but should not be used.
"""

from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from datetime import datetime
from app.repositories.loan_repository import LoanRepository
from app.schemas import LoanResponse
import logging

logger = logging.getLogger(__name__)


class LoanService:
    """
    Service for loan-related business logic.
    
    Handles data transformation and business rules.
    """
    
    def __init__(self, db: Session):
        """
        Initialize loan service.
        
        Args:
            db: Database session
        """
        self.repository = LoanRepository(db)
        self.db = db
    
    def get_loans(
        self,
        skip: int = 0,
        limit: int = 100,
        filters: Optional[Dict[str, Any]] = None
    ) -> List[LoanResponse]:
        """
        Get list of loans with optional filtering.
        
        Args:
            skip: Number of records to skip
            limit: Maximum number of records to return
            filters: Optional filters dictionary
            
        Returns:
            List of LoanResponse objects
        """
        # Pass all filters including is_repeat to repository
        # Repository will use precomputed is_repeat column if available
        if filters:
            loans = self.repository.get_by_filters(
                filters=filters,
                skip=skip,
                limit=limit
            )
        else:
            loans = self.repository.get_all(skip=skip, limit=limit)
        
        # Filter out None values and transform
        return [self._transform_loan(loan) for loan in loans if loan is not None]
    
    def get_loan_by_id(self, loan_id: int) -> Optional[LoanResponse]:
        """
        Get a single loan by ID.
        
        Args:
            loan_id: Loan/Instrument ID
            
        Returns:
            LoanResponse or None if not found
        """
        loan = self.repository.get_by_instrument_id(loan_id)
        if not loan:
            return None
        
        return self._transform_loan(loan)
    
    def get_loans_by_customer_id(
        self,
        customer_id: str,
        skip: int = 0,
        limit: int = 100
    ) -> List[LoanResponse]:
        """
        Get all loans for a specific customer.
        
        Args:
            customer_id: Customer ID
            skip: Number of records to skip
            limit: Maximum number of records to return
            
        Returns:
            List of LoanResponse objects
        """
        loans = self.repository.get_by_customer_id(
            customer_id=customer_id,
            skip=skip,
            limit=limit
        )
        return [self._transform_loan(loan) for loan in loans if loan is not None]
    
    def get_statistics(self) -> Dict[str, Any]:
        """
        Get loan statistics for dashboard.
        
        Returns:
            Dictionary with loan statistics
        """
        return self.repository.get_statistics()
    
    def _transform_loan(self, loan) -> LoanResponse:
        """
        Transform database model to response schema.
        
        Args:
            loan: Instrument model instance
            
        Returns:
            LoanResponse object
        """
        try:
            # Map duration from minutes to days and determine product type
            duration_minutes = 0
            if loan.duration is not None:
                try:
                    if isinstance(loan.duration, str):
                        duration_minutes = int(float(loan.duration.strip()))
                    else:
                        duration_minutes = int(float(str(loan.duration)))
                except (ValueError, TypeError, AttributeError):
                    duration_minutes = 0
            
            if not isinstance(duration_minutes, int):
                try:
                    duration_minutes = int(duration_minutes)
                except (ValueError, TypeError):
                    duration_minutes = 0
            
            duration_days = 0
            product_type = "7-Day"  # Default
            
            if loan.duration_unit and loan.duration_unit.lower() == "minutes":
                if duration_minutes == 3:
                    duration_days = 3
                    product_type = "7-Day"
                elif duration_minutes == 7:
                    duration_days = 7
                    product_type = "7-Day"
                elif duration_minutes == 14:
                    duration_days = 14
                    product_type = "14-Day"
                elif duration_minutes >= 20:
                    duration_days = 30
                    product_type = "30-Day"
                else:
                    duration_days = 7
                    product_type = "7-Day"
            else:
                duration_days = duration_minutes
            
            # Map status
            status_mapped = "Open"
            if loan.status:
                status_lower = loan.status.lower()
                if status_lower == "closed":
                    status_mapped = "Closed"
                elif status_lower == "open":
                    status_mapped = "Open"
                elif "default" in status_lower:
                    status_mapped = "Defaulted"
                else:
                    status_mapped = loan.status.capitalize()
            
            # Convert amount and balance to float
            loan_amount = 0.0
            if loan.amount is not None:
                try:
                    if isinstance(loan.amount, str):
                        loan_amount = float(loan.amount.strip())
                    else:
                        loan_amount = float(str(loan.amount))
                except (ValueError, TypeError, AttributeError):
                    loan_amount = 0.0
            
            loan_balance = 0.0
            if loan.balance is not None:
                try:
                    if isinstance(loan.balance, str):
                        loan_balance = float(loan.balance.strip())
                    else:
                        loan_balance = float(str(loan.balance))
                except (ValueError, TypeError, AttributeError):
                    loan_balance = 0.0
            
            # Calculate fees from receipts
            fees = 0.0
            receipt = None
            try:
                receipt = self.repository.get_receipt_for_loan(loan.instrument_id)
            except Exception as receipt_error:
                logger.warning(f"Error querying receipt for loan {loan.instrument_id}: {receipt_error}")
            
            if receipt:
                def safe_float(value, default=0.0):
                    if value is None:
                        return default
                    try:
                        if isinstance(value, str):
                            cleaned = value.strip().split('.')[0] if '.' in value else value.strip()
                            return float(cleaned) if cleaned else default
                        else:
                            return float(str(value))
                    except (ValueError, TypeError, AttributeError):
                        return default
                
                fees = (
                    safe_float(receipt.facilitation_fee_paid) +
                    safe_float(receipt.daily_fee_paid) +
                    safe_float(receipt.penalty_fee_paid) +
                    safe_float(receipt.rollover_fee_paid)
                )
            else:
                fees = loan_amount * 0.10
            
            # Calculate repaid amount
            repaid_amount = max(0.0, loan_amount - loan_balance)
            
            # Check if rolled over
            is_rolled_over = False
            if receipt and receipt.rollover_fee_paid:
                try:
                    rollover_fee = float(str(receipt.rollover_fee_paid).split('.')[0]) if isinstance(receipt.rollover_fee_paid, str) else float(receipt.rollover_fee_paid)
                    is_rolled_over = rollover_fee > 0
                except (ValueError, TypeError):
                    is_rolled_over = False
            
            # Use precomputed is_repeat from augmented view (no calculation needed)
            is_repeat = bool(loan.is_repeat) if hasattr(loan, 'is_repeat') and loan.is_repeat is not None else False
            
            # Convert datetime objects to ISO strings
            disbursed_iso = None
            if loan.disbursed_at:
                if isinstance(loan.disbursed_at, datetime):
                    disbursed_iso = loan.disbursed_at.isoformat()
                else:
                    disbursed_iso = str(loan.disbursed_at) if loan.disbursed_at else None
            
            due_iso = None
            if loan.initially_due_at:
                if isinstance(loan.initially_due_at, datetime):
                    due_iso = loan.initially_due_at.isoformat()
                else:
                    due_iso = str(loan.initially_due_at) if loan.initially_due_at else None
            
            return LoanResponse(
                instrument_id=loan.instrument_id,
                type=product_type,
                customer_id=loan.customer_id or "",
                amount=loan_amount,
                fees=fees,
                duration=duration_days,
                duration_unit="Days",
                status=status_mapped,
                disbursed_at=disbursed_iso or "",
                initially_due_at=due_iso or "",
                balance=loan_balance,
                repaid_amount=repaid_amount,
                is_rolled_over=is_rolled_over,
                is_repeat=is_repeat
            )
        except Exception as e:
            logger.error(f"Error transforming loan {loan.instrument_id if loan else 'unknown'}: {e}")
            raise

