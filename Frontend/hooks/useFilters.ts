/**
 * Custom hook for managing smart filters
 * Converts filter UI state to API filter parameters
 */

import { useMemo } from 'react';
import { Filter } from '../components/molecules/SmartFilter';
import { Gender, ProductType, LoanStatus } from '../types';

interface ApiFilters {
  gender?: string;
  status?: number | string;
  type?: string;
  date_from?: string;
  date_to?: string;
  eligible_only?: boolean;
  search?: string;
  age_min?: number;
  age_max?: number;
  // For loans
  customer_id?: string;
  amount_min?: number;
  amount_max?: number;
  is_repeat?: boolean;
}

/**
 * Convert age group string to age range for filtering
 */
const parseAgeGroup = (ageGroup: string): { min?: number; max?: number } => {
  if (ageGroup === '65+') {
    return { min: 65 };
  }
  
  const parts = ageGroup.split('-');
  if (parts.length === 2) {
    return {
      min: parseInt(parts[0]),
      max: parseInt(parts[1])
    };
  }
  
  return {};
};

/**
 * Convert smart filters to API filter parameters
 */
export const useFilterConversion = (filters: Filter[]) => {
  return useMemo(() => {
    const apiFilters: ApiFilters = {};
    
    filters.forEach(filter => {
      switch (filter.type) {
        case 'Gender':
          // Map to gender filter
          if (filter.value === Gender.Male || filter.value === Gender.Female) {
            apiFilters.gender = filter.value;
          }
          break;
          
        case 'Age Group':
          // Parse age group and set age_min/age_max
          const ageRange = parseAgeGroup(filter.value);
          if (ageRange.min !== undefined) {
            apiFilters.age_min = ageRange.min;
          }
          if (ageRange.max !== undefined) {
            apiFilters.age_max = ageRange.max;
          }
          break;
          
        case 'Product Type':
          // Map product type to loan type filter
          if (filter.value === ProductType.SevenDay) {
            apiFilters.type = '7-Day';
          } else if (filter.value === ProductType.FourteenDay) {
            apiFilters.type = '14-Day';
          } else if (filter.value === ProductType.ThirtyDay) {
            apiFilters.type = '30-Day';
          } else if (filter.value.toLowerCase?.() === 'none' || filter.value === 'None') {
            apiFilters.type = 'None';
          }
          break;
          
        case 'Status':
          // Map to loan status filter
          if (filter.value === LoanStatus.Open) {
            apiFilters.status = 'open';
          } else if (filter.value === LoanStatus.Closed) {
            apiFilters.status = 'closed';
          }
          break;
          
        case 'Customer Status':
          // Map customer status
          if (filter.value === 'Opted In') {
            apiFilters.status = 1;
          } else if (filter.value === 'Opted Out') {
            apiFilters.status = 0;
          } else if (filter.value === 'Eligible') {
            apiFilters.eligible_only = true;
          }
          break;
          
        case 'Date':
          // Parse date range
          const dateParts = filter.value.split(',');
          if (dateParts.length === 2) {
            if (dateParts[0]) apiFilters.date_from = dateParts[0];
            if (dateParts[1]) apiFilters.date_to = dateParts[1];
          } else if (dateParts.length === 1 && dateParts[0]) {
            // Single date - treat as from date
            apiFilters.date_from = dateParts[0];
          }
          break;
          
        case 'Repeat/First-Time':
          // Map to is_repeat filter
          if (filter.value === 'Repeat') {
            apiFilters.is_repeat = true;
          } else if (filter.value === 'First-Time') {
            apiFilters.is_repeat = false;
          }
          break;
      }
    });
    
    return apiFilters;
  }, [filters]);
};

/**
 * Filter customers client-side based on filters that can't be handled by API
 */
export const useClientSideCustomerFiltering = (
  customers: Array<{ age?: number; gender?: string }>,
  filters: Filter[]
): typeof customers => {
  return useMemo(() => {
    let filtered = [...customers];
    
    filters.forEach(filter => {
      switch (filter.type) {
        case 'Age Group':
          const ageRange = parseAgeGroup(filter.value);
          filtered = filtered.filter(item => {
            if (!item.age) return false;
            if (ageRange.min !== undefined && item.age < ageRange.min) return false;
            if (ageRange.max !== undefined && item.age > ageRange.max) return false;
            return true;
          });
          break;
      }
    });
    
    return filtered;
  }, [customers, filters]);
};

/**
 * Filter loans client-side based on filters that can't be handled by API
 * Requires customers array to get age/gender for loans
 */
export const useClientSideLoanFiltering = (
  loans: Array<{ customer_id?: string; is_repeat?: boolean; gender?: string }>,
  customers: Array<{ customer_id?: string | null; age?: number; gender?: string }>,
  filters: Filter[]
): typeof loans => {
  return useMemo(() => {
    let filtered = [...loans];
    
    // Create a map for quick customer lookup
    const customerMap = new Map(
      customers.map(c => [c.customer_id, c])
    );
    
    filters.forEach(filter => {
      switch (filter.type) {
        case 'Age Group':
          const ageRange = parseAgeGroup(filter.value);
          filtered = filtered.filter(loan => {
            const customer = loan.customer_id ? customerMap.get(loan.customer_id) : null;
            if (!customer || !customer.age) return false;
            if (ageRange.min !== undefined && customer.age < ageRange.min) return false;
            if (ageRange.max !== undefined && customer.age > ageRange.max) return false;
            return true;
          });
          break;
          
        case 'Gender':
          filtered = filtered.filter(loan => {
            // Check if loan has direct gender property, otherwise get from customer
            if (loan.gender) {
              return loan.gender === filter.value;
            }
            const customer = loan.customer_id ? customerMap.get(loan.customer_id) : null;
            return customer?.gender === filter.value;
          });
          break;
          
        case 'Repeat/First-Time':
          if (filter.value === 'Repeat') {
            filtered = filtered.filter(item => item.is_repeat === true);
          } else if (filter.value === 'First-Time') {
            filtered = filtered.filter(item => item.is_repeat === false);
          }
          break;
      }
    });
    
    return filtered;
  }, [loans, customers, filters]);
};

