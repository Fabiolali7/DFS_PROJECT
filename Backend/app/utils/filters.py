"""
Filter utilities for query parameter parsing and filtering.
Supports different dimensionality for dashboard filtering.
"""

from typing import Dict, Any, Optional, List
from datetime import datetime
from fastapi import Query
import logging

logger = logging.getLogger(__name__)


class FilterParser:
    """
    Parser for query parameters into filter dictionaries.
    
    Supports various filter types for different dashboard dimensions.
    """
    
    @staticmethod
    def parse_date_filter(date_str: Optional[str]) -> Optional[datetime]:
        """
        Parse date string to datetime object.
        
        Args:
            date_str: Date string in ISO format
            
        Returns:
            Datetime object or None
        """
        if not date_str:
            return None
        
        try:
            # Try ISO format
            return datetime.fromisoformat(date_str.replace('Z', '+00:00'))
        except (ValueError, AttributeError):
            try:
                # Try common formats
                for fmt in ['%Y-%m-%d', '%Y-%m-%d %H:%M:%S', '%Y/%m/%d']:
                    try:
                        return datetime.strptime(date_str, fmt)
                    except ValueError:
                        continue
            except Exception:
                pass
        
        logger.warning(f"Could not parse date: {date_str}")
        return None
    
    @staticmethod
    def parse_customer_filters(
        gender: Optional[str] = None,
        status: Optional[int] = None,
        nationality: Optional[str] = None,
        eligible_only: Optional[bool] = None,
        search: Optional[str] = None,
        age_min: Optional[int] = None,
        age_max: Optional[int] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Parse customer query filters.
        
        Args:
            gender: Filter by gender (Male, Female)
            status: Filter by status (1=Opted In, 0=Opted Out)
            nationality: Filter by nationality
            eligible_only: Only return eligible customers
            search: Search term for name/MSISDN/customer_id
            age_min: Minimum age
            age_max: Maximum age
            date_from: Filter customers created from date
            date_to: Filter customers created to date
            
        Returns:
            Dictionary of filters
        """
        filters = {}
        
        if gender:
            filters["gender"] = gender
        
        if status is not None:
            filters["status"] = status
        
        if nationality:
            filters["nationality"] = nationality
        
        if eligible_only:
            filters["eligible_only"] = True
        
        if search:
            filters["search"] = search
        
        if age_min is not None:
            filters["age_min"] = age_min
        
        if age_max is not None:
            filters["age_max"] = age_max
        
        if date_from:
            parsed_date = FilterParser.parse_date_filter(date_from)
            if parsed_date:
                filters["date_from"] = parsed_date
        
        if date_to:
            parsed_date = FilterParser.parse_date_filter(date_to)
            if parsed_date:
                filters["date_to"] = parsed_date
        
        return filters
    
    @staticmethod
    def parse_loan_filters(
        customer_id: Optional[str] = None,
        customer_msisdn: Optional[str] = None,
        status: Optional[str] = None,
        type: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        amount_min: Optional[float] = None,
        amount_max: Optional[float] = None,
        gender: Optional[str] = None,
        age_min: Optional[int] = None,
        age_max: Optional[int] = None,
        is_repeat: Optional[bool] = None
    ) -> Dict[str, Any]:
        """
        Parse loan query filters.
        
        Args:
            customer_id: Filter by customer ID
            status: Filter by loan status (open, closed, defaulted)
            type: Filter by loan type (7-Day, 14-Day, 30-Day)
            date_from: Filter loans from date
            date_to: Filter loans to date
            amount_min: Minimum loan amount
            amount_max: Maximum loan amount
            gender: Filter by customer gender (Male, Female)
            age_min: Filter by minimum customer age
            age_max: Filter by maximum customer age
            is_repeat: Filter by repeat loans (true) or first-time (false)
            
        Returns:
            Dictionary of filters
        """
        filters = {}
        
        if customer_id:
            filters["customer_id"] = customer_id

        if customer_msisdn:
            filters["customer_msisdn"] = customer_msisdn
        
        if status:
            filters["status"] = status
        
        if type:
            filters["type"] = type
        
        if date_from:
            parsed_date = FilterParser.parse_date_filter(date_from)
            if parsed_date:
                filters["date_from"] = parsed_date
        
        if date_to:
            parsed_date = FilterParser.parse_date_filter(date_to)
            if parsed_date:
                filters["date_to"] = parsed_date
        
        if amount_min is not None:
            filters["amount_min"] = amount_min
        
        if amount_max is not None:
            filters["amount_max"] = amount_max
        
        if gender:
            filters["gender"] = gender
        
        if age_min is not None:
            filters["age_min"] = age_min
        
        if age_max is not None:
            filters["age_max"] = age_max
        
        if is_repeat is not None:
            filters["is_repeat"] = is_repeat
        
        return filters


def parse_query_filters(
    request_params: Dict[str, Any],
    filter_type: str = "customer"
) -> Dict[str, Any]:
    """
    Parse query parameters into filter dictionary.
    
    Args:
        request_params: Dictionary of query parameters
        filter_type: Type of filters ("customer" or "loan")
        
    Returns:
        Dictionary of parsed filters
    """
    if filter_type == "customer":
        return FilterParser.parse_customer_filters(**request_params)
    elif filter_type == "loan":
        return FilterParser.parse_loan_filters(**request_params)
    else:
        return {}

