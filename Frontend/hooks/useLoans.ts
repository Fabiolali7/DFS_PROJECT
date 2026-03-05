/**
 * Custom hook for fetching loans
 * Provides loading, error, and data states
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Loan } from '../types';
import { getLoans, getLoan, getLoanStatistics } from '../services/loans.service';

const loansCache = new Map<string, { data: Loan[]; ts: number }>();

const stableStringify = (value: unknown) => {
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(entries));
};

export interface UseLoansFilters {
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

interface UseLoansOptions {
  skip?: number;
  limit?: number;
  filters?: UseLoansFilters;
  enabled?: boolean;
}

interface UseLoansReturn {
  loans: Loan[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export const useLoans = (options: UseLoansOptions = {}): UseLoansReturn => {
  const { skip = 0, limit = 100, filters, enabled = true } = options;
  const cacheKey = useMemo(
    () => `loans:${skip}:${limit}:${stableStringify(filters || {})}`,
    [skip, limit, filters]
  );
  const cached = loansCache.get(cacheKey);
  const [loans, setLoans] = useState<Loan[]>(cached?.data || []);
  const [isLoading, setIsLoading] = useState(enabled && !cached); // Start with loading if enabled
  const [error, setError] = useState<Error | null>(null);

  const fetchLoans = useCallback(async () => {
    if (!enabled) return;
    
    const existing = loansCache.get(cacheKey);
    setIsLoading(!existing);
    setError(null);
    
    try {
      const data = await getLoans(skip, limit, filters);
      loansCache.set(cacheKey, { data, ts: Date.now() });
      setLoans(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch loans'));
      if (!existing) {
        setLoans([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [skip, limit, filters, enabled, cacheKey]);

  useEffect(() => {
    fetchLoans();
  }, [fetchLoans]);

  return {
    loans,
    isLoading,
    error,
    refetch: fetchLoans,
  };
};

interface UseLoanOptions {
  loanId: number;
  enabled?: boolean;
}

interface UseLoanReturn {
  loan: Loan | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export const useLoan = (options: UseLoanOptions): UseLoanReturn => {
  const { loanId, enabled = true } = options;
  const [loan, setLoan] = useState<Loan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchLoan = useCallback(async () => {
    if (!enabled || !loanId) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const data = await getLoan(loanId);
      setLoan(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch loan'));
      setLoan(null);
    } finally {
      setIsLoading(false);
    }
  }, [loanId, enabled]);

  useEffect(() => {
    fetchLoan();
  }, [fetchLoan]);

  return {
    loan,
    isLoading,
    error,
    refetch: fetchLoan,
  };
};

interface UseLoanStatisticsReturn {
  statistics: {
    total_loans: number;
    open_loans: number;
    closed_loans: number;
    defaulted_loans: number;
    total_amount: number;
    total_balance: number;
    total_repaid: number;
  } | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export const useLoanStatistics = (enabled = true): UseLoanStatisticsReturn => {
  const [statistics, setStatistics] = useState<UseLoanStatisticsReturn['statistics']>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchStatistics = useCallback(async () => {
    if (!enabled) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const data = await getLoanStatistics();
      setStatistics(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch loan statistics'));
      setStatistics(null);
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    fetchStatistics();
  }, [fetchStatistics]);

  return {
    statistics,
    isLoading,
    error,
    refetch: fetchStatistics,
  };
};

