"""
API routes for customer operations.
Refactored to use service layer and repository pattern.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.connection import get_db
from app.services.customer_service import CustomerService
from app.schemas import CustomerResponse
from app.utils.filters import FilterParser
from app.utils.validators import validate_pagination_params
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/customers", tags=["customers"])


@router.get("", response_model=List[CustomerResponse])
async def get_customers(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    gender: Optional[str] = Query(None, description="Filter by gender (Male, Female)"),
    status: Optional[int] = Query(None, description="Filter by status (1=Opted In, 0=Opted Out)"),
    nationality: Optional[str] = Query(None, description="Filter by nationality"),
    eligible_only: Optional[bool] = Query(None, description="Only return eligible customers"),
    search: Optional[str] = Query(None, description="Search by name, MSISDN, or customer_id"),
    age_min: Optional[int] = Query(None, ge=0, le=150, description="Minimum age"),
    age_max: Optional[int] = Query(None, ge=0, le=150, description="Maximum age"),
    date_from: Optional[str] = Query(None, description="Filter customers created from date (ISO format)"),
    date_to: Optional[str] = Query(None, description="Filter customers created to date (ISO format)"),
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
        
        # Initialize service
        service = CustomerService(db)
        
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
        
        # Handle search separately if provided
        if search:
            customers = service.search_customers(
                search_term=search,
                skip=skip,
                limit=limit
            )
        elif eligible_only:
            customers = service.get_eligible_customers(
                skip=skip,
                limit=limit
            )
        else:
            customers = service.get_customers(
                skip=skip,
                limit=limit,
                filters=filters if filters else None
            )
        
        return customers
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching customers: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Error fetching customers: {str(e)}"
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
        service = CustomerService(db)
        customer = service.get_customer_by_id(customer_id)
        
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
        service = CustomerService(db)
        stats = service.get_statistics()
        return stats
        
    except Exception as e:
        logger.error(f"Error fetching customer statistics: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Error fetching customer statistics: {str(e)}"
        )
