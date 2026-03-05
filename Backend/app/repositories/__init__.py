"""
Repository layer for data access operations.
Provides abstraction over database queries for better testability and maintainability.
"""

from .customer_repository import CustomerRepository
from .loan_repository import LoanRepository

__all__ = ["CustomerRepository", "LoanRepository"]

