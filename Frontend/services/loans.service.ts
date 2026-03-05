/**
 * Loans Service
 * Handles all loan-related API calls
 */

import { apiClient } from '../lib/api-client';
import { Loan, LoanStatus, ProductType } from '../types';

// Use per-request cache busting when fresh data is needed.
const cacheBust = () => String(Date.now());

// Backend loan response type
interface BackendLoan {
  instrument_id: number;
  instrument_number: string | null;
  type: string | null;
  customer_id: string | null;
  amount: number | null;
  fees: number | null;
  duration: number | null;
  duration_unit: string | null;
  status: string | null;
  disbursed_at: string | null;
  initially_due_at: string | null;
  balance: number | null;
  repaid_amount: number | null;
  is_rolled_over: boolean | null;
  is_repeat: boolean | null;
  receipted_at: string | null;
  credit_limit: number | null;
  current_credit_limit: number | null;
  customer_msisdn: string | null;
  payment_scenario?: string | null;
}

interface LoanStatistics {
  total_loans: number;
  open_loans: number;
  closed_loans: number;
  defaulted_loans: number;
  total_amount: number;
  total_balance: number;
  total_repaid: number;
}

/**
 * Transform backend loan to frontend loan
 */
function transformLoan(backendLoan: BackendLoan): Loan {
  // Map status string to enum
  let status: LoanStatus = LoanStatus.Open;
  if (backendLoan.status) {
    const statusLower = backendLoan.status.toLowerCase();
    if (statusLower === 'closed') {
      status = LoanStatus.Closed;
    } else if (statusLower === 'defaulted') {
      status = LoanStatus.Defaulted;
    }
  }

  // Map type string to enum
  let type: ProductType | null = null;
  if (backendLoan.type) {
    if (backendLoan.type.includes('7') || backendLoan.type.toLowerCase().includes('seven')) {
      type = ProductType.SevenDay;
    } else if (backendLoan.type.includes('14') || backendLoan.type.toLowerCase().includes('fourteen')) {
      type = ProductType.FourteenDay;
    } else if (backendLoan.type.includes('30') || backendLoan.type.toLowerCase().includes('thirty')) {
      type = ProductType.ThirtyDay;
    }
  }

  return {
    instrument_id: backendLoan.instrument_id,
    instrument_number: backendLoan.instrument_number || null,
    type,
    customer_id: backendLoan.customer_id || '',
    amount: backendLoan.amount || 0,
    fees: backendLoan.fees || 0,
    duration: backendLoan.duration || 0,
    duration_unit: backendLoan.duration_unit || 'Days',
    status,
    disbursed_at: backendLoan.disbursed_at || null,
    initially_due_at: backendLoan.initially_due_at || null,
    balance: backendLoan.balance || 0,
    repaid_amount: backendLoan.repaid_amount || 0,
    is_rolled_over: backendLoan.is_rolled_over ?? false,
    is_repeat: backendLoan.is_repeat ?? false,
    receipted_at: backendLoan.receipted_at || null,
    credit_limit: backendLoan.credit_limit || null,
    current_credit_limit: backendLoan.current_credit_limit || null,
    customer_msisdn: backendLoan.customer_msisdn || null,
    payment_scenario: backendLoan.payment_scenario || null,
  };
}

/**
 * Get all loans with pagination and filters
 */
export const getLoans = async (
  skip = 0,
  limit = 100,
  filters?: {
    customer_id?: string;
    customer_msisdn?: string;
    status?: string;
    type?: string;
    date_from?: string;
    date_to?: string;
    amount_min?: number;
    amount_max?: number;
    gender?: string;
    age_min?: number;
    age_max?: number;
    is_repeat?: boolean;
  }
): Promise<Loan[]> => {
  const params: Record<string, string | number | boolean> = { skip, limit, cache_bust: cacheBust() };
  
  if (filters) {
    if (filters.customer_id) params.customer_id = filters.customer_id;
    if (filters.customer_msisdn) params.customer_msisdn = filters.customer_msisdn;
    if (filters.status) params.status = filters.status;
    if (filters.type) params.type = filters.type;
    if (filters.date_from) params.date_from = filters.date_from;
    if (filters.date_to) params.date_to = filters.date_to;
    if (filters.amount_min !== undefined) params.amount_min = filters.amount_min;
    if (filters.amount_max !== undefined) params.amount_max = filters.amount_max;
    if (filters.gender) params.gender = filters.gender;
    if (filters.age_min !== undefined) params.age_min = filters.age_min;
    if (filters.age_max !== undefined) params.age_max = filters.age_max;
    if (filters.is_repeat !== undefined) params.is_repeat = filters.is_repeat;
  }
  
  const backendLoans = await apiClient.get<BackendLoan[]>('/api/loans', params);
  return backendLoans.map(transformLoan);
};

/**
 * Get a single loan by ID
 */
export const getLoan = async (loanId: number): Promise<Loan> => {
  const backendLoan = await apiClient.get<BackendLoan>(`/api/loans/${loanId}`);
  return transformLoan(backendLoan);
};

/**
 * Get loan statistics
 */
export const getLoanStatistics = async (): Promise<LoanStatistics> => {
  return apiClient.get<LoanStatistics>('/api/loans/stats/summary', { cache_bust: cacheBust() });
};

