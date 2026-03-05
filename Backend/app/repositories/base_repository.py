"""
Base repository class providing common database operations.
"""

from typing import Generic, TypeVar, Type, Optional, List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, func
from app.db.models import Base

ModelType = TypeVar("ModelType", bound=Base)


class BaseRepository(Generic[ModelType]):
    """
    Base repository with common CRUD operations.
    
    This provides a foundation for all repositories and ensures
    consistent patterns across data access layers.
    """
    
    def __init__(self, model: Type[ModelType], db: Session):
        """
        Initialize repository with model and database session.
        
        Args:
            model: SQLAlchemy model class
            db: Database session
        """
        self.model = model
        self.db = db
    
    def get_by_id(self, id: Any) -> Optional[ModelType]:
        """
        Get a single record by ID.
        
        Args:
            id: Primary key value
            
        Returns:
            Model instance or None if not found
        """
        return self.db.query(self.model).filter(
            self.model.id == id
        ).first()
    
    def get_all(
        self,
        skip: int = 0,
        limit: int = 100,
        filters: Optional[Dict[str, Any]] = None,
        order_by: Optional[str] = None
    ) -> List[ModelType]:
        """
        Get all records with pagination and optional filtering.
        
        Args:
            skip: Number of records to skip
            limit: Maximum number of records to return
            filters: Dictionary of field: value filters
            order_by: Field name to order by
            
        Returns:
            List of model instances
        """
        query = self.db.query(self.model)
        
        # Apply filters
        if filters:
            query = self._apply_filters(query, filters)
        
        # Apply ordering
        # MSSQL requires ORDER BY when using OFFSET/LIMIT
        if order_by:
            order_attr = getattr(self.model, order_by, None)
            if order_attr is not None:
                query = query.order_by(order_attr)
        else:
            # Default ordering by primary key for MSSQL compatibility
            # Try common primary key names
            default_order_attr = None
            for pk_name in ['id', 'instrument_id', 'customer_id', 'loan_id', 'contract_id']:
                if hasattr(self.model, pk_name):
                    default_order_attr = getattr(self.model, pk_name)
                    break
            
            # If no common PK found, try to get primary key from mapper
            if default_order_attr is None:
                try:
                    pk_columns = [col for col in self.model.__table__.primary_key.columns]
                    if pk_columns:
                        default_order_attr = pk_columns[0]
                except (AttributeError, IndexError):
                    pass
            
            # If still no ordering, try created_at as fallback
            if default_order_attr is None:
                if hasattr(self.model, 'created_at'):
                    default_order_attr = getattr(self.model, 'created_at')
            
            if default_order_attr is not None:
                query = query.order_by(default_order_attr)
        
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
        query = self.db.query(func.count(self.model.id))
        
        if filters:
            query = self._apply_filters(query, filters)
        
        return query.scalar() or 0
    
    def _apply_filters(self, query, filters: Dict[str, Any]):
        """
        Apply filters to query.
        
        Args:
            query: SQLAlchemy query object
            filters: Dictionary of field: value filters
            
        Returns:
            Query with filters applied
        """
        for field, value in filters.items():
            if hasattr(self.model, field) and value is not None:
                attr = getattr(self.model, field)
                if isinstance(value, list):
                    query = query.filter(attr.in_(value))
                elif isinstance(value, dict):
                    # Support for range queries: {"gte": 10, "lte": 20}
                    if "gte" in value:
                        query = query.filter(attr >= value["gte"])
                    if "lte" in value:
                        query = query.filter(attr <= value["lte"])
                    if "gt" in value:
                        query = query.filter(attr > value["gt"])
                    if "lt" in value:
                        query = query.filter(attr < value["lt"])
                else:
                    query = query.filter(attr == value)
        
        return query
    
    def create(self, **kwargs) -> ModelType:
        """
        Create a new record.
        
        Args:
            **kwargs: Model field values
            
        Returns:
            Created model instance
        """
        instance = self.model(**kwargs)
        self.db.add(instance)
        self.db.commit()
        self.db.refresh(instance)
        return instance
    
    def update(self, id: Any, **kwargs) -> Optional[ModelType]:
        """
        Update a record by ID.
        
        Args:
            id: Primary key value
            **kwargs: Fields to update
            
        Returns:
            Updated model instance or None if not found
        """
        instance = self.get_by_id(id)
        if not instance:
            return None
        
        for key, value in kwargs.items():
            if hasattr(instance, key):
                setattr(instance, key, value)
        
        self.db.commit()
        self.db.refresh(instance)
        return instance
    
    def delete(self, id: Any) -> bool:
        """
        Delete a record by ID.
        
        Args:
            id: Primary key value
            
        Returns:
            True if deleted, False if not found
        """
        instance = self.get_by_id(id)
        if not instance:
            return False
        
        self.db.delete(instance)
        self.db.commit()
        return True

