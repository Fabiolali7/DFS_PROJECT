# Services Directory

This directory contains all service modules for API communication.

## Structure

All services follow the naming convention: `*.service.ts`

### Available Services

- **`auth.service.ts`** - Authentication and user management
  - Login/logout
  - User CRUD operations
  - Current user information

- **`customers.service.ts`** - Customer operations
  - Get customers (with filters)
  - Get customer by ID
  - Customer statistics

- **`loans.service.ts`** - Loan operations
  - Get loans (with filters)
  - Get loan by ID
  - Loan statistics

## Usage

```typescript
// Authentication
import { login, logout, getCurrentUser } from './services/auth.service';

// Customers
import { getCustomers, getCustomer } from './services/customers.service';

// Loans
import { getLoans, getLoan } from './services/loans.service';
```

## Architecture

All services use the unified API client from `lib/api-client.ts` which provides:
- Automatic token management
- Consistent error handling
- Type-safe requests
- Network error handling

## Migration from Old Services

The following old service files have been removed:
- ❌ `api.ts` - Split into `customers.service.ts` and `loans.service.ts`
- ❌ `auth.ts` - Consolidated into `auth.service.ts`
- ❌ `authApi.ts` - Consolidated into `auth.service.ts`

All functionality is now available in the new service files.

