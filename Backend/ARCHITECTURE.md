# DFS Dashboard Architecture

## Overview

This document describes the architecture of the DFS Dashboard backend, designed for scalability, maintainability, and optimal performance for read-heavy operations.

## Architecture Layers

### 1. API Layer (`app/api/`)
- **Purpose**: HTTP request/response handling
- **Responsibilities**:
  - Route definitions
  - Request validation
  - Response formatting
  - Error handling
- **Files**:
  - `auth.py`: Authentication endpoints
  - `customers.py`: Customer endpoints
  - `loans.py`: Loan endpoints

### 2. Service Layer (`app/services/`)
- **Purpose**: Business logic and data transformation
- **Responsibilities**:
  - Business rules enforcement
  - Data transformation (model → schema)
  - Orchestration of repository calls
- **Files**:
  - `auth_service.py`: Authentication business logic
  - `customer_service.py`: Customer business logic
  - `loan_service.py`: Loan business logic

### 3. Repository Layer (`app/repositories/`)
- **Purpose**: Data access abstraction
- **Responsibilities**:
  - Database queries
  - Query optimization
  - Filter application
- **Files**:
  - `base_repository.py`: Base repository with common CRUD operations
  - `customer_repository.py`: Customer data access
  - `loan_repository.py`: Loan data access

### 4. Core Layer (`app/core/`)
- **Purpose**: Application configuration and core services
- **Files**:
  - `config.py`: Application settings
  - `cache.py`: Caching service abstraction

### 5. Middleware (`app/middleware/`)
- **Purpose**: Request/response processing
- **Files**:
  - `cache_middleware.py`: Automatic response caching

### 6. Utilities (`app/utils/`)
- **Purpose**: Common utility functions
- **Files**:
  - `filters.py`: Query parameter parsing and filtering
  - `validators.py`: Request validation utilities

## Design Patterns

### Repository Pattern
- Abstracts database operations
- Enables easy testing and swapping of data sources
- Provides optimized queries for read-heavy operations

### Service Layer Pattern
- Separates business logic from API and data access
- Handles data transformation
- Enforces business rules

### Dependency Injection
- FastAPI's dependency system for clean architecture
- Database sessions injected via dependencies
- Services instantiated per request

## Caching Strategy

### Cache Service (`app/core/cache.py`)
- **Abstraction**: Unified interface for Redis and in-memory caching
- **Features**:
  - Automatic fallback to in-memory cache if Redis unavailable
  - TTL support
  - Pattern-based key deletion
  - Cache key generation utilities

### Cache Middleware (`app/middleware/cache_middleware.py`)
- **Purpose**: Automatic response caching for GET requests
- **Behavior**:
  - Caches successful GET responses (200 status)
  - Uses URL and query parameters for cache keys
  - Configurable TTL per endpoint type
  - Adds cache headers to responses

### Cache Configuration
- **Redis**: Primary cache store (when available)
- **In-Memory**: Fallback cache
- **TTL Settings** (in `config.py`):
  - `CACHE_TTL_HIGH_CONFIDENCE_RECOMMENDATIONS`: 16 hours
  - `CACHE_TTL_SEARCH_RESULTS`: 8 hours

## Filtering and Querying

### Filter Parser (`app/utils/filters.py`)
- **Purpose**: Parse query parameters into filter dictionaries
- **Features**:
  - Type-safe filter parsing
  - Date range filtering
  - Multi-dimensional filtering support
  - Search functionality

### Supported Filters

#### Customer Filters
- `gender`: Filter by gender
- `status`: Filter by status
- `nationality`: Filter by nationality
- `eligible_only`: Only return eligible customers
- `search`: Search by name, MSISDN, or customer_id

#### Loan Filters
- `customer_id`: Filter by customer ID
- `status`: Filter by loan status
- `type`: Filter by loan type
- `date_from`: Filter loans from date
- `date_to`: Filter loans to date
- `amount_min`: Minimum loan amount
- `amount_max`: Maximum loan amount

## Database Optimization

### Connection Pooling
- **Pool Size**: 20 connections
- **Max Overflow**: 30 additional connections
- **Pool Pre-ping**: Enabled (validates connections)
- **Pool Recycle**: 3600 seconds (1 hour)

### Query Optimization
- Indexed fields: `customer_id`, `msisdn`, `instrument_id`
- Pagination support on all list endpoints
- Efficient filtering at database level
- Statistics queries optimized with aggregations

## Best Practices

### Naming Conventions
- **Files**: snake_case (e.g., `customer_service.py`)
- **Classes**: PascalCase (e.g., `CustomerService`)
- **Functions/Methods**: snake_case (e.g., `get_customers`)
- **Constants**: UPPER_SNAKE_CASE (e.g., `CACHE_TTL`)

### Error Handling
- Consistent HTTP status codes
- Detailed error messages for debugging
- Logging of all errors
- Graceful degradation (e.g., cache fallback)

### Code Organization
- Single Responsibility Principle
- Separation of Concerns
- DRY (Don't Repeat Yourself)
- Dependency Inversion

## Scalability Considerations

### Read-Heavy Optimization
- Response caching at middleware level
- Repository-level query optimization
- Efficient pagination
- Database indexing

### Future Enhancements
- Redis clustering for distributed caching
- Database read replicas
- Query result pagination with cursor-based navigation
- Background job processing for heavy computations

## Testing Strategy

### Unit Tests
- Service layer business logic
- Repository data access
- Utility functions

### Integration Tests
- API endpoint testing
- Database integration
- Cache integration

### Performance Tests
- Load testing for read-heavy operations
- Cache hit rate monitoring
- Database query performance

## Deployment Considerations

### Environment Variables
- `DATABASE_URL`: Database connection string
- `REDIS_URL`: Redis connection string (optional)
- `SECRET_KEY`: JWT secret key
- `LDAP_SERVER`: LDAP server address

### Monitoring
- Cache hit/miss rates
- Database connection pool status
- API response times
- Error rates

## Migration Guide

### From Old Structure
1. API routes now use services instead of direct database access
2. Business logic moved from API to service layer
3. Database queries moved to repository layer
4. Caching automatically applied via middleware

### Adding New Endpoints
1. Create repository method in appropriate repository
2. Create service method in appropriate service
3. Create API endpoint that uses service
4. Add filters to `FilterParser` if needed
5. Update cache middleware paths if caching needed

