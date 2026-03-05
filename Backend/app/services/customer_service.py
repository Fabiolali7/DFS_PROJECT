"""
Service for customer business logic.
DEPRECATED: This service uses the old CustomerRepository from customers_view_augmented table.
All data should now come from dfs_customer_dashboard table via DashboardService.
This file is kept for reference but should not be used.
"""

from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from datetime import datetime
from app.repositories.customer_repository import CustomerRepository
from app.schemas import CustomerResponse
import logging

logger = logging.getLogger(__name__)


class CustomerService:
    """
    Service for customer-related business logic.
    
    Handles data transformation and business rules.
    """
    
    def __init__(self, db: Session):
        """
        Initialize customer service.
        
        Args:
            db: Database session
        """
        self.repository = CustomerRepository(db)
        self.db = db
    
    def get_customers(
        self,
        skip: int = 0,
        limit: int = 100,
        filters: Optional[Dict[str, Any]] = None
    ) -> List[CustomerResponse]:
        """
        Get list of customers with optional filtering.
        
        Args:
            skip: Number of records to skip
            limit: Maximum number of records to return
            filters: Optional filters dictionary
            
        Returns:
            List of CustomerResponse objects
        """
        if filters:
            customers = self.repository.get_by_filters(
                filters=filters,
                skip=skip,
                limit=limit
            )
        else:
            customers = self.repository.get_all(skip=skip, limit=limit)
        
        # Filter out None values and transform
        return [self._transform_customer(customer) for customer in customers if customer is not None]
    
    def get_customer_by_id(self, customer_id: int) -> Optional[CustomerResponse]:
        """
        Get a single customer by ID.
        
        Args:
            customer_id: Customer ID
            
        Returns:
            CustomerResponse or None if not found
        """
        customer = self.repository.get_by_id(customer_id)
        if not customer:
            return None
        
        return self._transform_customer(customer)
    
    def get_customer_by_customer_id(self, customer_id: str) -> Optional[CustomerResponse]:
        """
        Get customer by customer_id field.
        
        Args:
            customer_id: Customer ID string
            
        Returns:
            CustomerResponse or None if not found
        """
        customer = self.repository.get_by_customer_id(customer_id)
        if not customer:
            return None
        
        return self._transform_customer(customer)
    
    def search_customers(
        self,
        search_term: str,
        skip: int = 0,
        limit: int = 100
    ) -> List[CustomerResponse]:
        """
        Search customers by name, MSISDN, or customer_id.
        
        Args:
            search_term: Search term
            skip: Number of records to skip
            limit: Maximum number of records to return
            
        Returns:
            List of matching CustomerResponse objects
        """
        customers = self.repository.search(search_term, skip=skip, limit=limit)
        return [self._transform_customer(customer) for customer in customers if customer is not None]
    
    def get_eligible_customers(
        self,
        skip: int = 0,
        limit: int = 100
    ) -> List[CustomerResponse]:
        """
        Get customers who are eligible for loans.
        
        Args:
            skip: Number of records to skip
            limit: Maximum number of records to return
            
        Returns:
            List of eligible CustomerResponse objects
        """
        customers = self.repository.get_eligible_customers(skip=skip, limit=limit)
        return [self._transform_customer(customer) for customer in customers if customer is not None]
    
    def get_statistics(self) -> Dict[str, Any]:
        """
        Get customer statistics for dashboard.
        
        Returns:
            Dictionary with customer statistics
        """
        return self.repository.get_statistics()
    
    def _transform_customer(self, customer) -> CustomerResponse:
        """
        Transform database model to response schema.
        
        Uses precomputed columns from augmented view if available,
        otherwise falls back to computing values.
        
        Args:
            customer: Customer model instance
            
        Returns:
            CustomerResponse object
            
        Raises:
            ValueError: If customer is None
        """
        if customer is None:
            raise ValueError("Cannot transform None customer")
        
        try:
            # Use precomputed age from augmented view (no calculation needed)
            age = customer.age if hasattr(customer, 'age') and customer.age is not None else None
            
            # Use precomputed is_eligible from augmented view (no calculation needed)
            is_eligible = bool(customer.is_eligible) if hasattr(customer, 'is_eligible') and customer.is_eligible is not None else False
            
            # Use precomputed is_active from augmented view (no calculation needed)
            is_active = bool(customer.is_active) if hasattr(customer, 'is_active') and customer.is_active is not None else False
            
            # Convert datetime objects to ISO strings
            dob_iso = None
            if customer.date_of_birth:
                if isinstance(customer.date_of_birth, datetime):
                    dob_iso = customer.date_of_birth.isoformat()
                else:
                    dob_iso = str(customer.date_of_birth) if customer.date_of_birth else None
            
            created_iso = None
            if customer.created_at:
                if isinstance(customer.created_at, datetime):
                    created_iso = customer.created_at.isoformat()
                else:
                    created_iso = str(customer.created_at) if customer.created_at else None
            
            return CustomerResponse(
                id=customer.id,
                customer_id=customer.customer_id or None,
                gender=customer.gender or None,
                msisdn=customer.msisdn or "",
                last_name=customer.last_name or "",
                first_name=customer.first_name or "",
                date_of_birth=dob_iso,
                nationality=customer.nationality or "",
                credit_limit=float(customer.credit_limit) if customer.credit_limit else 0,
                current_credit_limit=float(customer.current_credit_limit) if customer.current_credit_limit else 0,
                created_at=created_iso or "",
                status=customer.status if customer.status is not None else 0,
                is_eligible=is_eligible,
                is_active=is_active,
                age=age or 0
            )
        except Exception as e:
            logger.error(f"Error transforming customer {customer.id if customer else 'unknown'}: {e}")
            raise

