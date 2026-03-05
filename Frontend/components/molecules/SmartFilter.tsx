/**
 * Smart Filter Component for DFS Dashboard
 * Allows filtering by Gender, Age Group, Product Type, Status, Repeat/First-Time, and Date ranges
 */

import React, { useState, useRef, useEffect } from 'react';
import { Filter as FilterIcon, X, Plus, ChevronDown, Check } from 'lucide-react';
import { Gender, ProductType, LoanStatus } from '../../types';
import { useAuth } from '../../contexts/AuthContext';

export interface Filter {
  id: string;
  type: 'Gender' | 'Age Group' | 'Product Type' | 'Status' | 'Repeat/First-Time' | 'Date' | 'Customer Status';
  value: string;
}

interface SmartFilterProps {
  filters: Filter[];
  onAddFilter: (filter: Filter) => void;
  onRemoveFilter: (id: string) => void;
  availableOptions?: {
    genders?: string[];
    ageGroups?: string[];
    productTypes?: string[];
    statuses?: string[];
    customerStatuses?: string[];
  };
  showActiveFilters?: boolean;
  excludeTypes?: Filter['type'][];
}

interface ActiveFiltersProps {
  filters: Filter[];
  onRemoveFilter: (id: string) => void;
}

// Helper function to format date filter values
const formatDateValue = (value: string): string => {
  const parts = value.split(',');
  if (parts.length === 2) {
    const from = parts[0] || '';
    const to = parts[1] || '';
    if (from && to) {
      return `${from} to ${to}`;
    } else if (from) {
      return `from ${from}`;
    } else if (to) {
      return `until ${to}`;
    }
  } else if (parts.length === 1 && parts[0]) {
    return parts[0];
  }
  return value;
};

// Separate component for displaying active filters
export const ActiveFilters: React.FC<ActiveFiltersProps> = ({ filters, onRemoveFilter }) => {
  if (filters.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 mb-4">
      <div className="flex items-center text-gray-600 dark:text-slate-400 mr-2">
        <FilterIcon size={16} className="mr-2" />
        <span className="text-sm font-medium">Active Filters:</span>
      </div>
      {filters.map(filter => (
        <div 
          key={filter.id} 
          className="flex items-center bg-gray-100 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-full px-3 py-1 text-sm text-gray-800 dark:text-slate-200 shadow-sm animate-fadeIn"
        >
          <span className="text-gray-600 dark:text-slate-400 mr-1.5 text-xs uppercase font-bold tracking-wide">
            {filter.type}:
          </span>
          <span className="font-medium">
            {filter.type === 'Date' ? formatDateValue(filter.value) : filter.value}
          </span>
          <button 
            onClick={() => onRemoveFilter(filter.id)}
            className="ml-2 p-0.5 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-full transition-colors"
            aria-label={`Remove ${filter.type} filter`}
          >
            <X size={14} className="text-gray-600 dark:text-slate-400" />
          </button>
        </div>
      ))}
    </div>
  );
};

// Age group definitions
const AGE_GROUPS = [
  '18-25',
  '26-35',
  '36-45',
  '46-55',
  '56-65',
  '65+'
];

const SmartFilter: React.FC<SmartFilterProps> = ({ 
  filters, 
  onAddFilter, 
  onRemoveFilter, 
  availableOptions,
  showActiveFilters = true, 
  excludeTypes = [] 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<Filter['type'] | null>(null);
  const [dropdownPosition, setDropdownPosition] = useState<'left' | 'right'>('left');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { user } = useAuth();

  // Role-based filter restrictions
  const roleBasedExcludedTypes: Filter['type'][] = [];
  const userRole = user?.role?.toLowerCase() || '';
  
  // Managers might have restrictions, adjust as needed
  if (userRole === 'user') {
    // Regular users might have limited filter access
    // Add restrictions here if needed
  }

  const allExcludedTypes = [...excludeTypes, ...roleBasedExcludedTypes];

  // Remove any existing filters that are now excluded due to role restrictions
  useEffect(() => {
    if (roleBasedExcludedTypes.length > 0) {
      const filtersToRemove = filters.filter(filter => 
        roleBasedExcludedTypes.includes(filter.type)
      );
      filtersToRemove.forEach(filter => {
        onRemoveFilter(filter.id);
      });
    }
  }, [roleBasedExcludedTypes, filters, onRemoveFilter]);

  // Calculate dropdown position based on available space
  useEffect(() => {
    if (isOpen && buttonRef.current) {
      const buttonRect = buttonRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const dropdownWidth = 256; // w-64 = 256px
      
      const spaceOnRight = viewportWidth - buttonRect.left;
      const spaceOnLeft = buttonRect.right;
      
      if (spaceOnRight < dropdownWidth && spaceOnLeft >= dropdownWidth) {
        setDropdownPosition('right');
      } else {
        setDropdownPosition('left');
      }
    }
  }, [isOpen]);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSelectedType(null);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [menuRef]);

  const handleSelectType = (type: Filter['type']) => {
    setSelectedType(type);
  };

  const handleSelectValue = (value: string) => {
    if (selectedType) {
      onAddFilter({
        id: Math.random().toString(36).substr(2, 9),
        type: selectedType,
        value: value
      });
      setIsOpen(false);
      setSelectedType(null);
    }
  };

  const handleDateRangeApply = () => {
    if (selectedType === 'Date') {
      let dateValue = '';
      if (dateFrom && dateTo) {
        dateValue = `${dateFrom},${dateTo}`;
      } else if (dateFrom) {
        dateValue = dateFrom;
      } else if (dateTo) {
        dateValue = `,${dateTo}`;
      }
      
      if (dateValue) {
        onAddFilter({
          id: Math.random().toString(36).substr(2, 9),
          type: 'Date',
          value: dateValue
        });
        setIsOpen(false);
        setSelectedType(null);
        setDateFrom('');
        setDateTo('');
      }
    }
  };

  const getOptionsForType = (type: Filter['type']): string[] => {
    switch (type) {
      case 'Gender':
        return availableOptions?.genders || [Gender.Male, Gender.Female];
      case 'Age Group':
        return availableOptions?.ageGroups || AGE_GROUPS;
      case 'Product Type':
        return availableOptions?.productTypes || [
          ProductType.SevenDay,
          ProductType.FourteenDay,
          ProductType.ThirtyDay,
          'None'
        ];
      case 'Status':
        return availableOptions?.statuses || [
          LoanStatus.Open,
          LoanStatus.Closed
        ];
      case 'Customer Status':
        return availableOptions?.customerStatuses || [
          'Opted In',
          'Opted Out',
          'Eligible',
          'Ineligible'
        ];
      case 'Repeat/First-Time':
        return ['Repeat', 'First-Time'];
      default:
        return [];
    }
  };

  const filterTypes: Filter['type'][] = [
    'Gender',
    'Age Group',
    'Product Type',
    'Status',
    'Repeat/First-Time',
    'Customer Status',
    'Date'
  ];

  return (
    <div className="flex items-center gap-2">
      {/* Show active filters if enabled */}
      {showActiveFilters && <ActiveFilters filters={filters} onRemoveFilter={onRemoveFilter} />}
      
      {/* Add Filter Button & Popover */}
      <div className="relative" ref={menuRef}>
        <button
          ref={buttonRef}
          onClick={() => setIsOpen(!isOpen)}
          className={`flex items-center gap-1.5 px-3 py-1 text-sm font-medium rounded-full transition-all duration-200 border ${
            isOpen 
              ? 'bg-blue-600/20 dark:bg-blue-600/20 text-blue-600 dark:text-blue-400 border-blue-500/50 dark:border-blue-500/50' 
              : 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 border-dashed border-gray-300 dark:border-slate-600 hover:border-gray-400 dark:hover:border-slate-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Plus size={14} />
          Add Filter
        </button>

        {isOpen && (
          <div 
            className={`absolute top-full mt-2 w-64 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg shadow-xl z-50 overflow-hidden ring-1 ring-black/10 dark:ring-black/50 ${
              dropdownPosition === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            {!selectedType ? (
              // Step 1: Choose Filter Category
              <div className="p-1">
                <div className="px-3 py-2 text-xs font-semibold text-gray-500 dark:text-slate-500 uppercase tracking-wider">
                  Filter by...
                </div>
                {filterTypes
                  .filter(type => !allExcludedTypes.includes(type))
                  .map((type) => (
                    <button
                      key={type}
                      onClick={() => handleSelectType(type)}
                      className="w-full text-left px-3 py-2 text-sm text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700/50 hover:text-gray-900 dark:hover:text-white rounded-md flex justify-between items-center transition-colors"
                    >
                      {type}
                      <ChevronDown size={14} className="text-gray-500 dark:text-slate-500 -rotate-90" />
                    </button>
                  ))}
              </div>
            ) : selectedType === 'Date' ? (
              // Step 2: Date Range Picker
              <div className="p-1">
                <div className="flex items-center px-2 py-2 border-b border-gray-200 dark:border-slate-700 mb-1">
                  <button 
                    onClick={() => {
                      setSelectedType(null);
                      setDateFrom('');
                      setDateTo('');
                    }} 
                    className="text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-white mr-2"
                  >
                    <ChevronDown size={14} className="rotate-90" />
                  </button>
                  <span className="text-sm font-semibold text-gray-900 dark:text-white">{selectedType}</span>
                </div>
                <div className="p-3 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">
                      From Date
                    </label>
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      max={dateTo || undefined}
                      className="w-full px-2 py-1.5 text-sm border border-gray-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">
                      To Date
                    </label>
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      min={dateFrom || undefined}
                      className="w-full px-2 py-1.5 text-sm border border-gray-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
                    />
                  </div>
                  <button
                    onClick={handleDateRangeApply}
                    disabled={!dateFrom && !dateTo}
                    className="w-full px-3 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed rounded-md transition-colors"
                  >
                    Apply Filter
                  </button>
                </div>
              </div>
            ) : (
              // Step 2: Choose Value
              <div className="p-1">
                <div className="flex items-center px-2 py-2 border-b border-gray-200 dark:border-slate-700 mb-1">
                  <button 
                    onClick={() => setSelectedType(null)} 
                    className="text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-white mr-2"
                  >
                    <ChevronDown size={14} className="rotate-90" />
                  </button>
                  <span className="text-sm font-semibold text-gray-900 dark:text-white">{selectedType}</span>
                </div>
                <div className="max-h-60 overflow-y-auto">
                  {getOptionsForType(selectedType).length > 0 ? (
                    getOptionsForType(selectedType).map(option => (
                      <button
                        key={option}
                        onClick={() => handleSelectValue(option)}
                        className="w-full text-left px-3 py-2 text-sm text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700/50 hover:text-gray-900 dark:hover:text-white rounded-md flex items-center gap-2 transition-colors"
                      >
                        {filters.some(f => f.type === selectedType && f.value === option) && (
                          <Check size={14} className="text-blue-500 dark:text-blue-400" />
                        )}
                        {option}
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-sm text-gray-500 dark:text-slate-500">
                      No options available
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SmartFilter;

