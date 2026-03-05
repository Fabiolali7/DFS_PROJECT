"""
Repository for dfs_customer_dashboard data access operations.
"""

import logging
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import or_, func, distinct
from sqlalchemy import text
from types import SimpleNamespace
from app.db.models import DFSCustomerDashboard
from .base_repository import BaseRepository

logger = logging.getLogger(__name__)


class DashboardRepository(BaseRepository[DFSCustomerDashboard]):
    """
    Repository for dashboard table database operations.
    
    Provides queries for the dfs_customer_dashboard table.
    """
    
    def __init__(self, db: Session):
        super().__init__(DFSCustomerDashboard, db)
    
    def get_by_id(self, instrument_id: str) -> Optional[DFSCustomerDashboard]:
        """
        Get a single record by instrument_id (primary key).
        
        Args:
            instrument_id: Instrument ID string
            
        Returns:
            Dashboard record or None if not found
        """
        return self.get_by_instrument_id(instrument_id)
    
    def get_all(
        self,
        skip: int = 0,
        limit: int = 100,
        filters: Optional[Dict[str, Any]] = None,
        order_by: Optional[str] = None
    ) -> List[DFSCustomerDashboard]:
        """
        Get all records with pagination and optional filtering.
        Filters out records with NULL instrument_id.
        
        Args:
            skip: Number of records to skip
            limit: Maximum number of records to return
            filters: Dictionary of field: value filters
            order_by: Field name to order by
            
        Returns:
            List of model instances
        """
        query = self.db.query(DFSCustomerDashboard)
        
        # Note: instrument_id can be NULL for inactive customers
        # We filter it out when we need loans only, but keep it for customer queries
        # For now, we filter NULLs to avoid issues with primary key
        # TODO: Consider using composite key or different approach for NULL instrument_ids
        if filters and filters.get('include_inactive', False):
            # Include inactive customers (NULL instrument_id)
            pass  # Don't filter
        else:
            # Default: only get records with instrument_id (active loans)
            query = query.filter(DFSCustomerDashboard.instrument_id.isnot(None))
        
        # Apply filters
        if filters:
            query = self._apply_filters(query, filters)
        
        # Apply ordering
        if order_by:
            order_attr = getattr(DFSCustomerDashboard, order_by, None)
            if order_attr is not None:
                query = query.order_by(order_attr)
        else:
            # Default ordering by instrument_id
            query = query.order_by(DFSCustomerDashboard.instrument_id)
        
        # Apply pagination
        return query.offset(skip).limit(limit).all()
    
    def count(self, filters: Optional[Dict[str, Any]] = None) -> int:
        """
        Count records matching optional filters.
        
        Args:
            filters: Dictionary of field: value filters
            
        Returns:
            Total count of matching records
        """
        query = self.db.query(func.count(DFSCustomerDashboard.instrument_id))
        
        # Filter out NULL instrument_ids
        query = query.filter(DFSCustomerDashboard.instrument_id.isnot(None))
        
        if filters:
            query = self._apply_filters(query, filters)
        
        return query.scalar() or 0
    
    def get_by_customer_id(self, customer_id: str) -> List[DFSCustomerDashboard]:
        """
        Get all records for a specific customer.
        
        Args:
            customer_id: Customer ID string
            
        Returns:
            List of dashboard records for the customer
        """
        return self.db.query(DFSCustomerDashboard).filter(
            DFSCustomerDashboard.customer_id == customer_id
        ).all()
    
    def get_by_instrument_id(self, instrument_id: str) -> Optional[DFSCustomerDashboard]:
        """
        Get record by instrument_id.
        
        Args:
            instrument_id: Instrument ID string
            
        Returns:
            Dashboard record or None
        """
        return self.db.query(DFSCustomerDashboard).filter(
            DFSCustomerDashboard.instrument_id == instrument_id
        ).first()
    
    def search(
        self,
        search_term: str,
        skip: int = 0,
        limit: int = 100
    ) -> List[DFSCustomerDashboard]:
        """
        Search records by customer name, customer_id, MSISDN, or instrument_id.
        
        Args:
            search_term: Search term
            skip: Number of records to skip
            limit: Maximum number of records to return
            
        Returns:
            List of matching records
        """
        search_filter = f"%{search_term}%"
        return self.db.query(DFSCustomerDashboard).filter(
            or_(
                DFSCustomerDashboard.first_name.ilike(search_filter),
                DFSCustomerDashboard.last_name.ilike(search_filter),
                DFSCustomerDashboard.customer_id.ilike(search_filter),
                DFSCustomerDashboard.customer_msisdn.ilike(search_filter),
                DFSCustomerDashboard.instrument_id.ilike(search_filter),
                DFSCustomerDashboard.instrument_number.ilike(search_filter)
            )
        ).offset(skip).limit(limit).all()
    
    def get_unique_customers_count(self) -> int:
        """
        Get count of unique customers.
        
        Returns:
            Number of unique customers
        """
        return self.db.query(
            func.count(distinct(DFSCustomerDashboard.customer_id))
        ).filter(
            DFSCustomerDashboard.customer_id.isnot(None)  # Only exclude NULL customer_id
        ).scalar() or 0
    
    def get_total_instruments_count(self) -> int:
        """
        Get total count of instruments/loans.
        
        Returns:
            Total number of instruments
        """
        return self.db.query(func.count(DFSCustomerDashboard.instrument_id)).filter(
            DFSCustomerDashboard.instrument_id.isnot(None)
        ).scalar() or 0
    
    def get_dfs_data(self) -> List[DFSCustomerDashboard]:
        """
        Fetch the full dfs_customer_dashboard table as dfs_data.
        """
        # NOTE: Many rows have NULL instrument_id. Because the ORM model uses instrument_id
        # as a (nullable) primary key, SQLAlchemy may materialize those rows as None and/or
        # collapse duplicates. For analytics we need ALL rows, so we fetch via raw SQL.
        rows = self.db.execute(text("SELECT * FROM dfs_customer_dashboard")).mappings().all()
        return [SimpleNamespace(**dict(r)) for r in rows]
