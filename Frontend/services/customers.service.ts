/**
 * Customers Service
 * Handles all customer-related API calls
 */

import { apiClient } from '../lib/api-client';
import { Customer } from '../types';

// Backend customer response type
interface BackendCustomer {
  id: number;
  customer_id: string | null;
  gender: string | null;
  msisdn: string | null;
  last_name: string | null;
  first_name: string | null;
  date_of_birth: string | null;
  nationality: string | null;
  credit_limit: number | null;
  current_credit_limit: number | null;
  created_at: string | null;
  status: number | null;
  is_eligible: boolean | null;
  is_active: boolean | null;
  age: number | null;
}

interface CustomerStatistics {
  total_customers: number;
  eligible_customers: number;
  ineligible_customers: number;
}

/**
 * Transform backend customer to frontend customer
 */
function transformCustomer(backendCustomer: BackendCustomer): Customer {
  return {
    id: backendCustomer.id,
    customer_id: backendCustomer.customer_id || null,
    gender: (backendCustomer.gender as any) || 'Male',
    msisdn: backendCustomer.msisdn ? parseInt(backendCustomer.msisdn) : 0,
    last_name: backendCustomer.last_name || '',
    first_name: backendCustomer.first_name || '',
    date_of_birth: backendCustomer.date_of_birth || new Date().toISOString(),
    nationality: backendCustomer.nationality || '',
    credit_limit: backendCustomer.credit_limit || 0,
    current_credit_limit: backendCustomer.current_credit_limit || 0,
    created_at: backendCustomer.created_at || new Date().toISOString(),
    status: backendCustomer.status ?? 0,
    is_eligible: backendCustomer.is_eligible ?? false,
    is_active: backendCustomer.is_active ?? false,
    age: backendCustomer.age || 0,
  };
}

/**
 * Get all customers with pagination and filters
 */
export const getCustomers = async (
  skip = 0,
  limit = 100,
  filters?: {
    gender?: string;
    status?: number;
    nationality?: string;
    eligible_only?: boolean;
    search?: string;
    age_min?: number;
    age_max?: number;
    date_from?: string;
    date_to?: string;
  }
): Promise<Customer[]> => {
  const params: Record<string, string | number | boolean> = { skip, limit };
  
  if (filters) {
    if (filters.gender) params.gender = filters.gender;
    if (filters.status !== undefined) params.status = filters.status;
    if (filters.nationality) params.nationality = filters.nationality;
    if (filters.eligible_only) params.eligible_only = filters.eligible_only;
    if (filters.search) params.search = filters.search;
    if (filters.age_min !== undefined) params.age_min = filters.age_min;
    if (filters.age_max !== undefined) params.age_max = filters.age_max;
    if (filters.date_from) params.date_from = filters.date_from;
    if (filters.date_to) params.date_to = filters.date_to;
  }
  
  const backendCustomers = await apiClient.get<BackendCustomer[]>('/api/customers', params);
  return backendCustomers.map(transformCustomer);
};

/**
 * Get a single customer by ID
 */
export const getCustomer = async (customerId: number): Promise<Customer> => {
  const backendCustomer = await apiClient.get<BackendCustomer>(`/api/customers/${customerId}`);
  return transformCustomer(backendCustomer);
};

/**
 * Get customer statistics
 */
export const getCustomerStatistics = async (): Promise<CustomerStatistics> => {
  return apiClient.get<CustomerStatistics>('/api/customers/stats/summary');
};

