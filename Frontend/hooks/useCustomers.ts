/**
 * Custom hook for fetching customers
 * Provides loading, error, and data states
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Customer } from '../types';
import { getCustomers, getCustomer, getCustomerStatistics } from '../services/customers.service';

const customersCache = new Map<string, { data: Customer[]; ts: number }>();

const stableStringify = (value: unknown) => {
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(entries));
};

export interface UseCustomersFilters {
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

interface UseCustomersOptions {
  skip?: number;
  limit?: number;
  filters?: UseCustomersFilters;
  enabled?: boolean;
}

interface UseCustomersReturn {
  customers: Customer[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export const useCustomers = (options: UseCustomersOptions = {}): UseCustomersReturn => {
  const { skip = 0, limit = 100, filters, enabled = true } = options;
  const cacheKey = useMemo(
    () => `customers:${skip}:${limit}:${stableStringify(filters || {})}`,
    [skip, limit, filters]
  );
  const cached = customersCache.get(cacheKey);
  const [customers, setCustomers] = useState<Customer[]>(cached?.data || []);
  const [isLoading, setIsLoading] = useState(enabled && !cached); // Start with loading if enabled
  const [error, setError] = useState<Error | null>(null);

  const fetchCustomers = useCallback(async () => {
    if (!enabled) return;
    
    const existing = customersCache.get(cacheKey);
    setIsLoading(!existing);
    setError(null);
    
    try {
      const data = await getCustomers(skip, limit, filters);
      customersCache.set(cacheKey, { data, ts: Date.now() });
      setCustomers(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch customers'));
      if (!existing) {
        setCustomers([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [skip, limit, filters, enabled, cacheKey]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  return {
    customers,
    isLoading,
    error,
    refetch: fetchCustomers,
  };
};

interface UseCustomerOptions {
  customerId: number;
  enabled?: boolean;
}

interface UseCustomerReturn {
  customer: Customer | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export const useCustomer = (options: UseCustomerOptions): UseCustomerReturn => {
  const { customerId, enabled = true } = options;
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchCustomer = useCallback(async () => {
    if (!enabled || !customerId) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const data = await getCustomer(customerId);
      setCustomer(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch customer'));
      setCustomer(null);
    } finally {
      setIsLoading(false);
    }
  }, [customerId, enabled]);

  useEffect(() => {
    fetchCustomer();
  }, [fetchCustomer]);

  return {
    customer,
    isLoading,
    error,
    refetch: fetchCustomer,
  };
};

interface UseCustomerStatisticsReturn {
  statistics: {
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
  } | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export const useCustomerStatistics = (
  enabled = true,
  filters?: {
    date_range?: 'week' | '2week' | 'month' | 'year';
    gender?: string;
    age_min?: number;
    age_max?: number;
    type?: string;
    status?: string;
    is_repeat?: boolean;
    date_from?: string;
    date_to?: string;
  }
): UseCustomerStatisticsReturn => {
  const [statistics, setStatistics] = useState<UseCustomerStatisticsReturn['statistics']>(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchStatistics = useCallback(async () => {
    if (!enabled) return;
    
    if (statistics) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);
    
    try {
      const data = await getCustomerStatistics(filters);
      setStatistics(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch customer statistics'));
      setStatistics(null);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [enabled, filters, statistics]);

  useEffect(() => {
    fetchStatistics();
  }, [fetchStatistics]);

  return {
    statistics,
    isLoading,
    isRefreshing,
    error,
    refetch: fetchStatistics,
  };
};

