/**
 * Custom hook for fetching customers
 * Provides loading, error, and data states
 */

import { useState, useEffect, useCallback } from 'react';
import { Customer } from '../types';
import { getCustomers, getCustomer, getCustomerStatistics } from '../services/customers.service';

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
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState(enabled); // Start with loading if enabled
  const [error, setError] = useState<Error | null>(null);

  const fetchCustomers = useCallback(async () => {
    if (!enabled) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const data = await getCustomers(skip, limit, filters);
      setCustomers(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch customers'));
      setCustomers([]);
    } finally {
      setIsLoading(false);
    }
  }, [skip, limit, filters, enabled]);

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
    ineligible_customers: number;
  } | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export const useCustomerStatistics = (enabled = true): UseCustomerStatisticsReturn => {
  const [statistics, setStatistics] = useState<UseCustomerStatisticsReturn['statistics']>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchStatistics = useCallback(async () => {
    if (!enabled) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const data = await getCustomerStatistics();
      setStatistics(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch customer statistics'));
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

