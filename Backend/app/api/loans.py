"""
API routes for loan/instrument operations.
Refactored to use service layer and repository pattern.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.connection import get_db
from app.services.dashboard_service import DashboardService
from app.schemas import LoanResponse
from app.utils.filters import FilterParser
from app.utils.validators import validate_pagination_params
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/loans", tags=["loans"])


@router.get("", response_model=List[LoanResponse])
async def get_loans(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    customer_id: Optional[str] = Query(None, description="Filter by customer ID"),
    customer_msisdn: Optional[str] = Query(None, description="Filter by customer MSISDN"),
    status: Optional[str] = Query(None, description="Filter by loan status (open, closed, defaulted)"),
    type: Optional[str] = Query(None, description="Filter by loan type (7-Day, 14-Day, 30-Day)"),
    date_from: Optional[str] = Query(None, description="Filter loans from date (ISO format)"),
    date_to: Optional[str] = Query(None, description="Filter loans to date (ISO format)"),
    amount_min: Optional[float] = Query(None, description="Minimum loan amount"),
    amount_max: Optional[float] = Query(None, description="Maximum loan amount"),
    gender: Optional[str] = Query(None, description="Filter by customer gender (Male, Female)"),
    age_min: Optional[int] = Query(None, ge=0, le=150, description="Filter by minimum customer age"),
    age_max: Optional[int] = Query(None, ge=0, le=150, description="Filter by maximum customer age"),
    is_repeat: Optional[bool] = Query(None, description="Filter by repeat loans (true) or first-time (false)"),
    cache_bust: Optional[str] = Query(None, description="Bypass server cache (useful after refresh)"),
    db: Session = Depends(get_db)
):
    """
    Get list of loans with pagination and optional filtering.
    
    Args:
        skip: Number of records to skip
        limit: Maximum number of records to return
        customer_id: Filter by customer ID
        status: Filter by loan status
        type: Filter by loan type
        date_from: Filter loans from date
        date_to: Filter loans to date
        amount_min: Minimum loan amount
        amount_max: Maximum loan amount
        db: Database session
    
    Returns:
        List of loans
    """
    try:
        # Validate pagination parameters
        skip, limit = validate_pagination_params(skip, limit)
        
        # Initialize service - using DashboardService for dfs_customer_dashboard table
        service = DashboardService(db)
        
        # Parse filters
        filters = FilterParser.parse_loan_filters(
            customer_id=customer_id,
            customer_msisdn=customer_msisdn,
            status=status,
            type=type,
            date_from=date_from,
            date_to=date_to,
            amount_min=amount_min,
            amount_max=amount_max,
            gender=gender,
            age_min=age_min,
            age_max=age_max,
            is_repeat=is_repeat
        )
        
        # Get loans from dashboard table
        # Add customer_id to filters if provided
        if customer_id and filters:
            filters['customer_id'] = customer_id
        elif customer_id:
            filters = {'customer_id': customer_id}
        if customer_msisdn and filters:
            filters['customer_msisdn'] = customer_msisdn
        elif customer_msisdn:
            filters = {'customer_msisdn': customer_msisdn}
        
        loans = service.get_loans(
            skip=skip,
            limit=limit,
            filters=filters if filters else None,
            cache_bust=cache_bust
        )
        
        return loans
        
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        error_details = traceback.format_exc()
        logger.error(f"Error fetching loans: {str(e)}", exc_info=True)
        logger.error(f"Full traceback: {error_details}")
        raise HTTPException(
            status_code=500,
            detail=f"Error fetching loans: {str(e)}. Check server logs for details."
        )


@router.get("/{loan_id}", response_model=LoanResponse)
async def get_loan(
    loan_id: int,
    db: Session = Depends(get_db)
):
    """
    Get a single loan by ID.
    
    Args:
        loan_id: Loan/Instrument ID
        db: Database session
    
    Returns:
        Loan details
        
    Raises:
        HTTPException: If loan not found
    """
    try:
        service = DashboardService(db)
        # Get loan by contract_id (loan_id is converted from contract_id hash)
        # We'll need to get all loans and find the one matching the hash
        loans = service.get_loans(skip=0, limit=1000)
        loan = next((l for l in loans if l.instrument_id == loan_id), None)
        
        if not loan:
            raise HTTPException(status_code=404, detail="Loan not found")
        
        return loan
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching loan: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Error fetching loan: {str(e)}"
        )


@router.get("/stats/summary", response_model=dict)
async def get_loan_statistics(
    cache_bust: Optional[str] = Query(None, description="Bypass server cache (useful after refresh)"),
    db: Session = Depends(get_db)
):
    """
    Get loan statistics for dashboard.
    
    Args:
        db: Database session
    
    Returns:
        Dictionary with loan statistics
    """
    try:
        service = DashboardService(db)
        stats = service.get_statistics(cache_bust=cache_bust)
        return stats
        
    except Exception as e:
        logger.error(f"Error fetching loan statistics: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Error fetching loan statistics: {str(e)}"
        )
