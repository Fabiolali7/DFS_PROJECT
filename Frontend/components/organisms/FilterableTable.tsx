/**
 * Filterable Table Component
 * Wraps tables with SmartFilter functionality
 * Refetches data from API when filters change
 */

import React, { useState, useMemo } from 'react';
import SmartFilter, { Filter } from '../molecules/SmartFilter';
import { useFilterConversion } from '../../hooks/useFilters';
import { useCustomers, useLoans } from '../../hooks';
import { CustomerTable, LoanTable } from './Tables';
import { Loader2 } from 'lucide-react';

export const FilterableCustomerTable: React.FC = () => {
  const [filters, setFilters] = useState<Filter[]>([]);
  
  // Convert filters to API format
  const apiFilters = useFilterConversion(filters);
  
  // Separate customer-specific filters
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
  
  // Fetch customers with filters
  const { customers, isLoading, error } = useCustomers({
    skip: 0,
    limit: 1000,
    filters: Object.keys(customerFilters).length > 0 ? customerFilters : undefined,
    enabled: true,
  });
  
  const handleAddFilter = (filter: Filter) => {
    setFilters(prev => [...prev, filter]);
  };
  
  const handleRemoveFilter = (id: string) => {
    setFilters(prev => prev.filter(f => f.id !== id));
  };
  
  // Extract available options from data
  const availableOptions = useMemo(() => {
    const genders = Array.from(new Set(customers.map(c => c.gender).filter(Boolean)));
    const ageGroups = ['18-25', '26-35', '36-45', '46-55', '56-65', '65+'];
    const customerStatuses = ['Opted In', 'Opted Out', 'Eligible', 'Ineligible'];
    
    return {
      genders: genders.length > 0 ? genders : undefined,
      ageGroups,
      customerStatuses,
    };
  }, [customers]);
  
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-red-500">
        <p>Error loading customers: {error.message}</p>
      </div>
    );
  }
  
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <Loader2 className="animate-spin mb-4" size={48} />
        <p className="font-medium">Loading customers...</p>
      </div>
    );
  }
  
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Customers</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">View customer records and details</p>
        </div>
        <SmartFilter
          filters={filters}
          onAddFilter={handleAddFilter}
          onRemoveFilter={handleRemoveFilter}
          availableOptions={availableOptions}
          excludeTypes={['Product Type', 'Status', 'Repeat/First-Time']}
        />
      </div>
      {isLoading ? (
        <div className="flex flex-col items-center justify-center h-96">
          <Loader2 className="animate-spin mb-4" size={48} />
          <p className="font-medium">Loading customers...</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center h-96 text-red-500">
          <p>Error loading customers: {error.message}</p>
        </div>
      ) : (
        <CustomerTable customers={customers} />
      )}
    </div>
  );
};

export const FilterableLoanTable: React.FC = () => {
  const [filters, setFilters] = useState<Filter[]>([]);
  
  // Convert filters to API format
  const apiFilters = useFilterConversion(filters);
  
  // Separate loan-specific filters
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
  
  // Fetch loans with filters
  const { loans, isLoading, error } = useLoans({
    skip: 0,
    limit: 1000,
    filters: Object.keys(loanFilters).length > 0 ? loanFilters : undefined,
    enabled: true,
  });
  
  const handleAddFilter = (filter: Filter) => {
    setFilters(prev => [...prev, filter]);
  };
  
  const handleRemoveFilter = (id: string) => {
    setFilters(prev => prev.filter(f => f.id !== id));
  };
  
  // Extract available options from data
  const availableOptions = useMemo(() => {
    const productTypes = Array.from(new Set(loans.map(l => l.type).filter(Boolean)));
    const statuses = Array.from(new Set(loans.map(l => l.status).filter(Boolean)));
    
    return {
      productTypes: productTypes.length > 0 ? productTypes : undefined,
      statuses: statuses.length > 0 ? statuses : undefined,
    };
  }, [loans]);
  
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-red-500">
        <p>Error loading loans: {error.message}</p>
      </div>
    );
  }
  
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <Loader2 className="animate-spin mb-4" size={48} />
        <p className="font-medium">Loading loans...</p>
      </div>
    );
  }
  
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Loan Portfolio</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">View loan portfolio and details</p>
        </div>
        <SmartFilter
          filters={filters}
          onAddFilter={handleAddFilter}
          onRemoveFilter={handleRemoveFilter}
          availableOptions={availableOptions}
          excludeTypes={['Customer Status']}
        />
      </div>
      {isLoading ? (
        <div className="flex flex-col items-center justify-center h-96">
          <Loader2 className="animate-spin mb-4" size={48} />
          <p className="font-medium">Loading loans...</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center h-96 text-red-500">
          <p>Error loading loans: {error.message}</p>
        </div>
      ) : (
        <LoanTable loans={loans} />
      )}
    </div>
  );
};
