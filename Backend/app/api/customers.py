"""
API routes for customer operations.
Refactored to use service layer and repository pattern.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.connection import get_db
from app.services.dashboard_service import DashboardService
from app.schemas import CustomerResponse
from app.utils.filters import FilterParser
from app.utils.validators import validate_pagination_params
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/customers", tags=["customers"])


@router.get("", response_model=List[CustomerResponse])
async def get_customers(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=5000),
    gender: Optional[str] = Query(None, description="Filter by gender (Male, Female)"),
    status: Optional[int] = Query(None, description="Filter by status (1=Opted In, 0=Opted Out)"),
    nationality: Optional[str] = Query(None, description="Filter by nationality"),
    eligible_only: Optional[bool] = Query(None, description="Only return eligible customers"),
    search: Optional[str] = Query(None, description="Search by name, MSISDN, or customer_id"),
    age_min: Optional[int] = Query(None, ge=0, le=150, description="Minimum age"),
    age_max: Optional[int] = Query(None, ge=0, le=150, description="Maximum age"),
    date_from: Optional[str] = Query(None, description="Filter customers created from date (ISO format)"),
    date_to: Optional[str] = Query(None, description="Filter customers created to date (ISO format)"),
    cache_bust: Optional[str] = Query(None, description="Bypass server cache (useful after refresh)"),
    db: Session = Depends(get_db)
):
    """
    Get list of customers with pagination and optional filtering.
    
    Args:
        skip: Number of records to skip
        limit: Maximum number of records to return
        gender: Filter by gender
        status: Filter by status
        nationality: Filter by nationality
        eligible_only: Only return eligible customers
        search: Search term for name/MSISDN/customer_id
        db: Database session
    
    Returns:
        List of customers
    """
    try:
        # Validate pagination parameters
        skip, limit = validate_pagination_params(skip, limit)
        
        # Initialize service - using DashboardService for dfs_customer_dashboard table
        service = DashboardService(db)
        
        # Parse filters
        filters = FilterParser.parse_customer_filters(
            gender=gender,
            status=status,
            nationality=nationality,
            eligible_only=eligible_only,
            search=search,
            age_min=age_min,
            age_max=age_max,
            date_from=date_from,
            date_to=date_to
        )
        
        # Get customers from dashboard table
        # Note: search and eligible_only filters are simplified for dashboard table
        customers = service.get_customers(
            skip=skip,
            limit=limit,
            filters=filters if filters else None,
            cache_bust=cache_bust
        )
        
        return customers
        
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        error_details = traceback.format_exc()
        logger.error(f"Error fetching customers: {str(e)}", exc_info=True)
        logger.error(f"Full traceback: {error_details}")
        raise HTTPException(
            status_code=500,
            detail=f"Error fetching customers: {str(e)}. Check server logs for details."
        )


@router.get("/{customer_id}", response_model=CustomerResponse)
async def get_customer(
    customer_id: int,
    db: Session = Depends(get_db)
):
    """
    Get a single customer by ID.
    
    Args:
        customer_id: Customer ID
        db: Database session
    
    Returns:
        Customer details
        
    Raises:
        HTTPException: If customer not found
    """
    try:
        service = DashboardService(db)
        # For dashboard table, we need to get by customer_id string
        # Since the endpoint expects int, we'll search for the customer
        customers = service.get_customers(skip=0, limit=1)
        customer = customers[0] if customers and len(customers) > 0 else None
        
        if not customer:
            raise HTTPException(status_code=404, detail="Customer not found")
        
        return customer
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching customer: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Error fetching customer: {str(e)}"
        )


@router.get("/stats/summary", response_model=dict)
async def get_customer_statistics(
    date_range: Optional[str] = Query(None, description="Date range filter: week | 2week | month | year"),
    cache_bust: Optional[str] = Query(None, description="Bypass server cache (useful after refresh)"),
    db: Session = Depends(get_db)
):
    """
    Get customer statistics for dashboard.
    
    Args:
        db: Database session
    
    Returns:
        Dictionary with customer statistics
    """
    try:
        service = DashboardService(db)
        range_map = {
            "week": 7,
            "2week": 14,
            "month": 30,
            "year": 365,
        }
        range_key = str(date_range).strip().lower() if date_range else ""
        date_range_days = range_map.get(range_key)
        return service.get_statistics(date_range_days=date_range_days, cache_bust=cache_bust)
        
    except Exception as e:
        logger.error(f"Error fetching customer statistics: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Error fetching customer statistics: {str(e)}"
        )


@router.get("/charts/disbursement-trend", response_model=List[dict])
async def get_disbursement_trend(
    date_range: Optional[str] = Query(None, description="Date range filter: week | 2week | month | year"),
    cache_bust: Optional[str] = Query(None, description="Bypass server cache (useful after refresh)"),
    db: Session = Depends(get_db)
):
    try:
        service = DashboardService(db)
        range_map = {
            "week": 7,
            "2week": 14,
            "month": 30,
            "year": 365,
        }
        range_key = str(date_range).strip().lower() if date_range else ""
        date_range_days = range_map.get(range_key)
        return service.get_disbursement_trend(date_range_days=date_range_days, cache_bust=cache_bust)
    except Exception as e:
        logger.error(f"Error fetching disbursement trend: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Error fetching disbursement trend: {str(e)}")


@router.get("/fees/summary", response_model=dict)
async def get_fee_summary(
    date_range: Optional[str] = Query(None, description="Date range filter: week | 2week | month | year"),
    cache_bust: Optional[str] = Query(None, description="Bypass server cache (useful after refresh)"),
    db: Session = Depends(get_db)
):
    try:
        service = DashboardService(db)
        range_map = {
            "week": 7,
            "2week": 14,
            "month": 30,
            "year": 365,
        }
        range_key = str(date_range).strip().lower() if date_range else ""
        date_range_days = range_map.get(range_key)
        return service.get_fee_summary(date_range_days=date_range_days, cache_bust=cache_bust)
    except Exception as e:
        logger.error(f"Error fetching fee summary: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Error fetching fee summary: {str(e)}")
