/**
 * Filterable Charts Component
 * Wraps OverviewCharts with SmartFilter functionality
 * Refetches data from API when filters change
 */

import React, { useState, useMemo } from 'react';
import SmartFilter, { Filter } from '../molecules/SmartFilter';
import { OverviewCharts } from './OverviewCharts';
import { useCustomers, useLoans } from '../../hooks';
import { useFilterConversion } from '../../hooks/useFilters';
import { Loader2 } from 'lucide-react';

interface FilterableChartsProps {
  // Optional: if not provided, will fetch data internally
  initialCustomers?: any[];
  initialLoans?: any[];
}

export const FilterableCharts: React.FC<FilterableChartsProps> = () => {
  const [filters, setFilters] = useState<Filter[]>([]);
  
  // Convert filters to API format
  const apiFilters = useFilterConversion(filters);
  
  // Separate filters for customers and loans
  const customerFilters = useMemo(() => {
    const customerApiFilters: any = {};
    if (apiFilters.gender) customerApiFilters.gender = apiFilters.gender;
    if (apiFilters.status !== undefined && typeof apiFilters.status === 'number') {
      customerApiFilters.status = apiFilters.status;
    }
    if (apiFilters.eligible_only) customerApiFilters.eligible_only = apiFilters.eligible_only;
    if (apiFilters.age_min !== undefined) customerApiFilters.age_min = apiFilters.age_min;
    if (apiFilters.age_max !== undefined) customerApiFilters.age_max = apiFilters.age_max;
    if (apiFilters.date_from) customerApiFilters.date_from = apiFilters.date_from;
    if (apiFilters.date_to) customerApiFilters.date_to = apiFilters.date_to;
    return customerApiFilters;
  }, [apiFilters]);
  
  const loanFilters = useMemo(() => {
    const loanApiFilters: any = {};
    if (apiFilters.status && typeof apiFilters.status === 'string') {
      loanApiFilters.status = apiFilters.status;
    }
    if (apiFilters.type) loanApiFilters.type = apiFilters.type;
    if (apiFilters.date_from) loanApiFilters.date_from = apiFilters.date_from;
    if (apiFilters.date_to) loanApiFilters.date_to = apiFilters.date_to;
    if (apiFilters.gender) loanApiFilters.gender = apiFilters.gender;
    if (apiFilters.age_min !== undefined) loanApiFilters.age_min = apiFilters.age_min;
    if (apiFilters.age_max !== undefined) loanApiFilters.age_max = apiFilters.age_max;
    if (apiFilters.is_repeat !== undefined) loanApiFilters.is_repeat = apiFilters.is_repeat;
    return loanApiFilters;
  }, [apiFilters]);
  
  // Fetch data with filters
  const { customers, isLoading: customersLoading, error: customersError } = useCustomers({
    skip: 0,
    limit: 1000,
    filters: Object.keys(customerFilters).length > 0 ? customerFilters : undefined,
    enabled: true,
  });
  
  const { loans, isLoading: loansLoading, error: loansError } = useLoans({
    skip: 0,
    limit: 1000,
    filters: Object.keys(loanFilters).length > 0 ? loanFilters : undefined,
    enabled: true,
  });
  
  const isLoading = customersLoading || loansLoading;
  const hasError = customersError || loansError;
  
  const handleAddFilter = (filter: Filter) => {
    setFilters(prev => [...prev, filter]);
  };
  
  const handleRemoveFilter = (id: string) => {
    setFilters(prev => prev.filter(f => f.id !== id));
  };
  
  // Extract available options from data
  const availableOptions = useMemo(() => {
    const genders = Array.from(new Set([
      ...customers.map(c => c.gender).filter(Boolean),
    ]));
    
    const productTypes = Array.from(new Set(loans.map(l => l.type).filter(Boolean)));
    const statuses = Array.from(new Set(loans.map(l => l.status).filter(Boolean)));
    const customerStatuses = ['Opted In', 'Opted Out', 'Eligible', 'Ineligible'];
    const ageGroups = ['18-25', '26-35', '36-45', '46-55', '56-65', '65+'];
    
    return {
      genders: genders.length > 0 ? genders : undefined,
      productTypes: productTypes.length > 0 ? productTypes : undefined,
      statuses: statuses.length > 0 ? statuses : undefined,
      customerStatuses,
      ageGroups,
    };
  }, [customers, loans]);
  
  if (hasError) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-red-500">
        <p>Error loading data: {customersError?.message || loansError?.message}</p>
      </div>
    );
  }
  
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard Overview</h2>
        <SmartFilter
          filters={filters}
          onAddFilter={handleAddFilter}
          onRemoveFilter={handleRemoveFilter}
          availableOptions={availableOptions}
        />
      </div>
      <OverviewCharts 
        customers={customers} 
        loans={loans} 
        customersLoading={customersLoading}
        loansLoading={loansLoading}
      />
    </div>
  );
};

