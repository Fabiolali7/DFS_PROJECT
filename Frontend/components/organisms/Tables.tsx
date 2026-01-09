import React, { useState, useMemo } from 'react';
import { Customer, Loan } from '../../types';
import { Card } from '../atoms/Card';
import { Badge } from '../atoms/Badge';
import { Search, Download, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

interface TableProps<T> {
  data: T[];
  title: string;
  description?: string;
  columns: {
    key: string;
    label: string;
    render?: (item: T) => React.ReactNode;
  }[];
  searchPlaceholder?: string;
  searchKeys?: (keyof T)[];
  onExport?: () => void;
  exportLabel?: string;
}

function Table<T extends { id?: number; instrument_id?: number }>({
  data,
  title,
  description,
  columns,
  searchPlaceholder = "Search...",
  searchKeys = [],
  onExport,
  exportLabel = "Export All"
}: TableProps<T>) {
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Filter data based on search term
  const filteredData = useMemo(() => {
    if (!searchTerm.trim()) return data;
    
    const term = searchTerm.toLowerCase();
    return data.filter(item => {
      return searchKeys.some(key => {
        const value = item[key];
        if (value === null || value === undefined) return false;
        return String(value).toLowerCase().includes(term);
      });
    });
  }, [data, searchTerm, searchKeys]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedData = filteredData.slice(startIndex, endIndex);

  // Reset to first page when search changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, itemsPerPage]);

  const handleSearch = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  const handleExport = () => {
    if (onExport) {
      onExport();
    } else {
      // Default CSV export
      const csvContent = [
        columns.map(col => col.label).join(','),
        ...filteredData.map(item =>
          columns.map(col => {
            const value = col.render ? col.render(item) : (item as any)[col.key];
            return `"${String(value || '').replace(/"/g, '""')}"`;
          }).join(',')
        )
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      const filename = title ? title.toLowerCase().replace(/\s+/g, '_') : 'data';
      link.setAttribute('download', `${filename}_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <div className="space-y-6">
      {/* Search and Export Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            placeholder={searchPlaceholder}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleSearch}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-bk-blue focus:border-transparent"
          />
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
            <span>Show:</span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-bk-blue focus:border-transparent"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span>per page</span>
          </div>
          <button
            onClick={handleExport}
            className="px-4 py-2 bg-bk-blue hover:bg-blue-700 text-white rounded-lg flex items-center gap-2 transition-colors text-sm font-medium"
          >
            <Download size={16} />
            {exportLabel}
          </button>
        </div>
      </div>


      {/* Table */}
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-600 dark:text-slate-300">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white font-semibold border-b border-slate-200 dark:border-slate-700">
            <tr>
              {columns.map((col, index) => (
                <th
                  key={col.key}
                  className={`p-4 ${index === 0 ? 'rounded-tl-lg' : ''} ${index === columns.length - 1 ? 'rounded-tr-lg' : ''}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
            {paginatedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-8 text-center text-slate-500 dark:text-slate-400">
                  {searchTerm ? 'No results found for your search.' : 'No data available.'}
                </td>
              </tr>
            ) : (
              paginatedData.map((item, rowIndex) => (
                <tr
                  key={item.id || item.instrument_id || rowIndex}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  {columns.map((col) => (
                    <td key={col.key} className="p-4">
                      {col.render ? col.render(item) : (item as any)[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <div className="text-sm text-slate-600 dark:text-slate-400">
            Showing {startIndex + 1} to {Math.min(endIndex, filteredData.length)} of {filteredData.length} entries
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              aria-label="First page"
            >
              <ChevronsLeft size={18} />
            </button>
            <button
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              aria-label="Previous page"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (currentPage <= 3) {
                  pageNum = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = currentPage - 2 + i;
                }
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      currentPage === pageNum
                        ? 'bg-bk-blue text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              aria-label="Next page"
            >
              <ChevronRight size={18} />
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              aria-label="Last page"
            >
              <ChevronsRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export const CustomerTable: React.FC<{ customers: Customer[] }> = ({ customers }) => {
  const columns = [
    {
      key: 'id',
      label: 'ID',
      render: (customer: Customer) => `#${customer.id}`
    },
    {
      key: 'name',
      label: 'Name',
      render: (customer: Customer) => (
        <span className="font-medium">{customer.first_name} {customer.last_name}</span>
      )
    },
    {
      key: 'gender',
      label: 'Gender',
      render: (customer: Customer) => customer.gender
    },
    {
      key: 'msisdn',
      label: 'MSISDN',
      render: (customer: Customer) => customer.msisdn
    },
    {
      key: 'credit_limit',
      label: 'Credit Limit',
      render: (customer: Customer) => (
        <span className="font-mono">RWF {customer.current_credit_limit.toLocaleString()}</span>
      )
    },
    {
      key: 'status',
      label: 'Status',
      render: (customer: Customer) => (
        <Badge color={customer.status === 1 ? 'green' : 'gray'}>
          {customer.status === 1 ? 'Opted In' : 'Opted Out'}
        </Badge>
      )
    }
  ];

  return (
    <Table
      data={customers}
      title=""
      description=""
      columns={columns}
      searchPlaceholder="Search customers by name, ID, email, phone... (Press Enter to search)"
      searchKeys={['first_name', 'last_name', 'msisdn', 'customer_id']}
      exportLabel="Export All"
    />
  );
};

export const LoanTable: React.FC<{ loans: Loan[] }> = ({ loans }) => {
  const columns = [
    {
      key: 'instrument_id',
      label: 'Loan ID',
      render: (loan: Loan) => `#${loan.instrument_id}`
    },
    {
      key: 'type',
      label: 'Type',
      render: (loan: Loan) => loan.type
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (loan: Loan) => (
        <span className="font-medium text-bk-blue dark:text-blue-400">
          RWF {loan.amount.toLocaleString()}
        </span>
      )
    },
    {
      key: 'balance',
      label: 'Balance',
      render: (loan: Loan) => `RWF ${loan.balance.toLocaleString()}`
    },
    {
      key: 'disbursed_at',
      label: 'Disbursed',
      render: (loan: Loan) => new Date(loan.disbursed_at).toLocaleDateString()
    },
    {
      key: 'status',
      label: 'Status',
      render: (loan: Loan) => (
        <Badge
          color={
            loan.status === 'Open' ? 'blue' :
            loan.status === 'Closed' ? 'green' : 'red'
          }
        >
          {loan.status}
        </Badge>
      )
    }
  ];

  return (
    <Table
      data={loans}
      title=""
      description=""
      columns={columns}
      searchPlaceholder="Search loans by ID, customer ID, type... (Press Enter to search)"
      searchKeys={['instrument_id', 'customer_id', 'type', 'status']}
      exportLabel="Export All"
    />
  );
};
