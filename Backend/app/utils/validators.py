"""
Validation utilities for request parameters.
"""

from typing import Tuple
from fastapi import HTTPException, status


def validate_pagination_params(
    skip: int = 0,
    limit: int = 100
) -> Tuple[int, int]:
    """
    Validate and normalize pagination parameters.
    
    Args:
        skip: Number of records to skip
        limit: Maximum number of records to return
        
    Returns:
        Tuple of (validated_skip, validated_limit)
        
    Raises:
        HTTPException: If parameters are invalid
    """
    if skip < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="skip must be >= 0"
        )
    
    if limit < 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="limit must be >= 1"
        )
    
    if limit > 5000:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="limit must be <= 5000"
        )
    
    return skip, limit

