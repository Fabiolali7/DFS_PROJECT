/**
 * Customers Service
 * Handles all customer-related API calls
 */

import { apiClient } from '../lib/api-client';
import { Customer } from '../types';

// Use per-request cache busting for endpoints that support it.
const cacheBust = () => String(Date.now());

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
  is_active_recent?: boolean | null;
  is_partial_repayment?: boolean | null;
  is_full_repayment?: boolean | null;
  age: number | null;
  loans_taken?: number | null;
  total_limit_used?: number | null;
  in_arrears?: boolean | null;
  payment_scenario?: string | null;
  payment_scenarios?: string[] | null;
  latest_disbursement_at?: string | null;
  latest_repayment_at?: string | null;
  last_disbursement_amount?: number | null;
  open_loan_balance?: number | null;
  arrears_loan_balance?: number | null;
}

interface CustomerStatistics {
  total_customers: number;
  eligible_customers: number;
  active_customers: number;
  repeat_borrowers?: number;
  arrears_customers?: number;
  total_disbursement: number;
  total_repayment: number;
  repayment_percentage: number;
  outstanding_amount: number;
  past_due_amount: number;
  total_fees: number;
  avg_disbursement: number;
  last_7_days?: {
    start_date: string;
    end_date: string;
    total_loans: number;
    total_disbursement: number;
    total_repayment: number;
    total_fees: number;
    repayment_percentage: number;
  };
}

/**
 * Transform backend customer to frontend customer
 */
function transformCustomer(backendCustomer: BackendCustomer): Customer {
  return {
    id: backendCustomer.id,
    customer_id: backendCustomer.customer_id || null,
    gender: (backendCustomer.gender as any) || null,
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
    is_active_recent: backendCustomer.is_active_recent ?? false,
    is_partial_repayment: backendCustomer.is_partial_repayment ?? false,
    is_full_repayment: backendCustomer.is_full_repayment ?? false,
    age: backendCustomer.age || 0,
    loans_taken: backendCustomer.loans_taken ?? 0,
    total_limit_used: backendCustomer.total_limit_used ?? 0,
    in_arrears: backendCustomer.in_arrears ?? false,
    payment_scenario: backendCustomer.payment_scenario ?? null,
    payment_scenarios: backendCustomer.payment_scenarios ?? null,
    latest_disbursement_at: backendCustomer.latest_disbursement_at ?? null,
    latest_repayment_at: backendCustomer.latest_repayment_at ?? null,
    last_disbursement_amount: backendCustomer.last_disbursement_amount ?? null,
    open_loan_balance: backendCustomer.open_loan_balance ?? null,
    arrears_loan_balance: backendCustomer.arrears_loan_balance ?? null,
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
  const params: Record<string, string | number | boolean> = { skip, limit, cache_bust: cacheBust() };
  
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
export const getCustomerStatistics = async (filters?: {
  date_range?: 'week' | '2week' | 'month' | 'year';
  gender?: string;
  age_min?: number;
  age_max?: number;
  type?: string; // '7-Day' | '14-Day' | '30-Day' | 'None'
  status?: string; // 'open' | 'closed'
  is_repeat?: boolean;
  date_from?: string;
  date_to?: string;
}): Promise<CustomerStatistics> => {
  const params: Record<string, string> = { cache_bust: cacheBust() };
  if (filters?.date_range) params.date_range = filters.date_range;
  return apiClient.get<CustomerStatistics>('/api/customers/stats/summary', params);
};

export const getDisbursementTrend = async (filters?: {
  date_range?: 'week' | '2week' | 'month' | 'year';
  cache_bust?: string;
}): Promise<Array<{ date: string; volume: number; value: number }>> => {
  const params: Record<string, string> = {};
  if (filters?.date_range) params.date_range = filters.date_range;
  if (filters?.cache_bust) params.cache_bust = filters.cache_bust;
  return apiClient.get<Array<{ date: string; volume: number; value: number }>>(
    '/api/customers/charts/disbursement-trend',
    params
  );
};

export const getFeeSummary = async (filters?: {
  date_range?: 'week' | '2week' | 'month' | 'year';
  cache_bust?: string;
}): Promise<{
  by_tenor: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
  by_gender: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
  by_province: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
  by_age: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
  payment_scenarios: Array<{ label: string; customers: number; loans?: number; repayment: number; repayment_percentage: number; earned: number }>;
  test_table: Array<{ label: string; customers: number; loans?: number; repayment: number; repayment_percentage: number; earned: number }>;
}> => {
  const params: Record<string, string> = {};
  if (filters?.date_range) params.date_range = filters.date_range;
  if (filters?.cache_bust) params.cache_bust = filters.cache_bust;
  return apiClient.get('/api/customers/fees/summary', params);
};
