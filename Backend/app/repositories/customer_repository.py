"""
Repository for customer data access operations.
DEPRECATED: This repository uses the old Customer model from customers_view_augmented table.
All data should now come from dfs_customer_dashboard table via DashboardRepository.
This file is kept for reference but should not be used.
"""

from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, func
# DEPRECATED: Customer model removed - use DFSCustomerDashboard instead
# from app.db.models import Customer
from .base_repository import BaseRepository

# Placeholder to prevent import errors - this repository should not be used
class Customer:
    pass


class CustomerRepository(BaseRepository[Customer]):
    """
    Repository for customer-related database operations.
    
    Provides optimized queries for read-heavy dashboard operations.
    """
    
    def __init__(self, db: Session):
        super().__init__(Customer, db)
    
    def get_by_customer_id(self, customer_id: str) -> Optional[Customer]:
        """
        Get customer by customer_id field.
        
        Args:
            customer_id: Customer ID string
            
        Returns:
            Customer instance or None
        """
        return self.db.query(Customer).filter(
            Customer.customer_id == customer_id
        ).first()
    
    def get_by_msisdn(self, msisdn: str) -> Optional[Customer]:
        """
        Get customer by MSISDN (phone number).
        
        Args:
            msisdn: Phone number
            
        Returns:
            Customer instance or None
        """
        return self.db.query(Customer).filter(
            Customer.msisdn == msisdn
        ).first()
    
    def search(
        self,
        search_term: str,
        skip: int = 0,
        limit: int = 100
    ) -> List[Customer]:
        """
        Search customers by name, MSISDN, or customer_id.
        
        Args:
            search_term: Search term
            skip: Number of records to skip
            limit: Maximum number of records to return
            
        Returns:
            List of matching customers
        """
        search_filter = f"%{search_term}%"
        return self.db.query(Customer).filter(
            or_(
                Customer.first_name.ilike(search_filter),
                Customer.last_name.ilike(search_filter),
                Customer.msisdn.ilike(search_filter),
                Customer.customer_id.ilike(search_filter)
            )
        ).order_by(Customer.id).offset(skip).limit(limit).all()
    
    def get_eligible_customers(
        self,
        skip: int = 0,
        limit: int = 100
    ) -> List[Customer]:
        """
        Get customers who are eligible for loans.
        
        Uses precomputed is_eligible column if available, otherwise calculates.
        
        Args:
            skip: Number of records to skip
            limit: Maximum number of records to return
            
        Returns:
            List of eligible customers
        """
        if hasattr(Customer, 'is_eligible'):
            # Use precomputed is_eligible column from augmented view
            return self.db.query(Customer).filter(
                Customer.is_eligible == True
            ).order_by(Customer.id).offset(skip).limit(limit).all()
        else:
            # Fallback: calculate eligibility
            return self.db.query(Customer).filter(
                and_(
                    Customer.credit_limit > 0,
                    Customer.current_credit_limit > 0,
                    Customer.current_credit_limit <= Customer.credit_limit
                )
            ).order_by(Customer.id).offset(skip).limit(limit).all()
    
    def get_by_filters(
        self,
        filters: Dict[str, Any],
        skip: int = 0,
        limit: int = 100,
        order_by: Optional[str] = None
    ) -> List[Customer]:
        """
        Get customers with advanced filtering.
        
        Args:
            filters: Dictionary of filters (e.g., {"gender": "M", "status": 1})
            skip: Number of records to skip
            limit: Maximum number of records to return
            order_by: Field name to order by
            
        Returns:
            List of matching customers
        """
        from datetime import datetime, date
        from sqlalchemy import extract
        
        query = self.db.query(Customer)
        
        # Apply filters
        if filters.get("gender"):
            query = query.filter(Customer.gender == filters["gender"])
        
        if filters.get("status") is not None:
            query = query.filter(Customer.status == filters["status"])
        
        if filters.get("nationality"):
            query = query.filter(Customer.nationality == filters["nationality"])
        
        # Use precomputed is_eligible if available (from augmented view)
        if filters.get("eligible_only"):
            if hasattr(Customer, 'is_eligible'):
                # Use precomputed is_eligible column
                query = query.filter(Customer.is_eligible == True)
            else:
                # Fallback: calculate eligibility
                query = query.filter(
                    and_(
                        Customer.credit_limit > 0,
                        Customer.current_credit_limit > 0,
                        Customer.current_credit_limit <= Customer.credit_limit
                    )
                )
        
        # Age filtering - use precomputed age column if available
        if filters.get("age_min") is not None or filters.get("age_max") is not None:
            age_min = filters.get("age_min")
            age_max = filters.get("age_max")
            
            if hasattr(Customer, 'age'):
                # Use precomputed age column from augmented view
                if age_min is not None:
                    query = query.filter(Customer.age >= age_min)
                if age_max is not None:
                    query = query.filter(Customer.age <= age_max)
            else:
                # Fallback: calculate age from date_of_birth
                from datetime import datetime
                today = datetime.now().date()
                
                if age_min is not None:
                    max_birth_year = today.year - age_min
                    max_birth_date = date(max_birth_year, 12, 31)
                    query = query.filter(Customer.date_of_birth <= max_birth_date)
                
                if age_max is not None:
                    min_birth_year = today.year - age_max
                    min_birth_date = date(min_birth_year, 1, 1)
                    query = query.filter(Customer.date_of_birth >= min_birth_date)
        
        # Date range filtering on created_at
        if filters.get("date_from"):
            query = query.filter(Customer.created_at >= filters["date_from"])
        
        if filters.get("date_to"):
            query = query.filter(Customer.created_at <= filters["date_to"])
        
        # Apply ordering
        if order_by:
            order_attr = getattr(Customer, order_by, None)
            if order_attr is not None:
                query = query.order_by(order_attr)
        else:
            # Default ordering by created_at descending
            query = query.order_by(Customer.created_at.desc())
        
        return query.offset(skip).limit(limit).all()
    
    def get_statistics(self) -> Dict[str, Any]:
        """
        Get customer statistics for dashboard.
        
        Uses precomputed is_eligible column if available.
        
        Returns:
            Dictionary with customer statistics including:
            - total_customers: Total count of all customers
            - opted_in_customers: Customers with status = 1 (Opted In)
            - opted_out_customers: Customers with status = 0 (Opted Out)
            - eligible_customers: Customers eligible for loans
            - ineligible_customers: Customers not eligible for loans
        """
        # Total Customers: Count all records in customers_view_augmented
        total = self.db.query(func.count(Customer.id)).scalar() or 0
        
        # Opted Out Customers: status = 0
        opted_out = self.db.query(func.count(Customer.id)).filter(
            Customer.status == 0
        ).scalar() or 0
        
        # Opted In Customers: status = 1
        opted_in = self.db.query(func.count(Customer.id)).filter(
            Customer.status == 1
        ).scalar() or 0
        
        # Eligible Customers: Using precomputed is_eligible column if available
        if hasattr(Customer, 'is_eligible'):
            # Use precomputed is_eligible column
            eligible = self.db.query(func.count(Customer.id)).filter(
                Customer.is_eligible == True
            ).scalar() or 0
        else:
            # Fallback: calculate eligibility
            eligible = self.db.query(func.count(Customer.id)).filter(
                and_(
                    Customer.credit_limit > 0,
                    Customer.current_credit_limit > 0,
                    Customer.current_credit_limit <= Customer.credit_limit
                )
            ).scalar() or 0
        
        return {
            "total_customers": total,
            "opted_in_customers": opted_in,
            "opted_out_customers": opted_out,
            "eligible_customers": eligible,
            "ineligible_customers": total - eligible
        }

