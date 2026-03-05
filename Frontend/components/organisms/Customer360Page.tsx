import React, { useEffect, useMemo, useState } from 'react';
import { Card } from '../atoms/Card';
import { useCustomers, useLoans, useCustomerStatistics } from '../../hooks';
import { Loader2 } from 'lucide-react';
import { Customer, Loan } from '../../types';
import { getFeeSummary } from '../../services/customers.service';

const formatNumber = (value: number, decimals = 0) => {
  const n = Number(value || 0);
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

const formatDate = (value?: string | null) => {
  if (!value) return 'N/A';
  const d = new Date(value);
  if (d.toString() === 'Invalid Date') return value;
  return d.toLocaleDateString('en-GB');
};

const formatStatus = (value?: string | null) => {
  const s = String(value || '').trim();
  if (!s) return 'Unknown';
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
};

const getLoanTypeCounts = (loans: Loan[]) => {
  const counts: Record<string, number> = {};
  loans.forEach((loan) => {
    const type = loan.type || 'Other';
    counts[type] = (counts[type] || 0) + 1;
  });
  return counts;
};

const normalizeScenario = (value?: string | null) => String(value || 'Unknown').trim().toLowerCase();
const scenarioRowsCache: { rows: Array<any>; ts: number } = { rows: [], ts: 0 };
const statsCache: { data: any | null } = { data: null };

type CustomerGroup = 'all' | 'eligible' | 'active' | 'repeat' | 'arrears' | `scenario:${string}`;

export const Customer360Page: React.FC = () => {
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<CustomerGroup>('all');
  const [itemsPerPage, setItemsPerPage] = useState<number | 'all'>(10);
  const [page, setPage] = useState(1);
  const [selectedCustomerKey, setSelectedCustomerKey] = useState<string | null>(null);
  const [scenarioRows, setScenarioRows] = useState<
    Array<{
      label: string;
      customers: number;
      loans?: number;
      repayment?: number;
      repayment_percentage?: number;
      earned?: number;
    }>
  >([]);
  const [scenarioLoading, setScenarioLoading] = useState(true);
  const [scenarioError, setScenarioError] = useState<string | null>(null);

  const { customers, isLoading: customersLoading, error: customersError } = useCustomers({
    skip: 0,
    limit: 5000,
    enabled: true,
  });
  const { statistics } = useCustomerStatistics(true);
  useEffect(() => {
    if (statistics) statsCache.data = statistics;
  }, [statistics]);
  const safeCustomers = useMemo(
    () => (customers || []).filter((c) => Boolean(c)) as Customer[],
    [customers]
  );

  const selectedCustomer = useMemo(() => {
    if (!selectedCustomerKey) return null;
    return (
      safeCustomers.find(
        (c) => String(c.customer_id || c.id) === selectedCustomerKey
      ) || null
    );
  }, [safeCustomers, selectedCustomerKey]);

  const loanFilters = useMemo(() => {
    if (!selectedCustomer) return undefined;
    if (selectedCustomer.customer_id) {
      return { customer_id: String(selectedCustomer.customer_id) };
    }
    if (selectedCustomer.msisdn) {
      return { customer_msisdn: String(selectedCustomer.msisdn) };
    }
    return undefined;
  }, [selectedCustomer]);
  const { loans, error: loansError } = useLoans({
    skip: 0,
    limit: 1000,
    filters: loanFilters,
    enabled: Boolean(loanFilters),
  });

  const groupCustomers = useMemo(() => {
    if (selectedGroup === 'eligible') {
      return safeCustomers.filter((c) => Number(c.credit_limit || 0) > 0);
    }
    if (selectedGroup === 'active') {
      return safeCustomers.filter((c) => Number(c.total_limit_used || 0) > 0);
    }
    if (selectedGroup === 'repeat') {
      return safeCustomers.filter((c) => Number(c.loans_taken || 0) > 1);
    }
    if (selectedGroup === 'arrears') {
      return safeCustomers.filter((c) => Number(c.arrears_loan_balance || 0) > 0 || Boolean(c.in_arrears));
    }
    const scenarioLabel =
      selectedGroup === 'all' && scenarioRows.length ? scenarioRows[0].label : selectedGroup.replace('scenario:', '');
    if (scenarioLabel) {
      const scenario = normalizeScenario(scenarioLabel);
      return safeCustomers.filter((c) => {
        const list = c.payment_scenarios || (c.payment_scenario ? [c.payment_scenario] : []);
        return (list.length ? list : ['Unknown']).some((item) => normalizeScenario(item) === scenario);
      });
    }
    return safeCustomers;
  }, [safeCustomers, selectedGroup, scenarioRows]);

  const scenarioCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    safeCustomers.forEach((c) => {
      const list = c.payment_scenarios || (c.payment_scenario ? [c.payment_scenario] : ['Unknown']);
      const unique = new Set(list.length ? list : ['Unknown']);
      unique.forEach((scenario) => {
        const key = String(scenario || 'Unknown').trim();
        counts[key] = (counts[key] || 0) + 1;
      });
    });
    return counts;
  }, [safeCustomers]);

  const groupCounts = useMemo(() => {
    const cachedStats = statistics || statsCache.data;
    const eligible = cachedStats?.eligible_customers ?? safeCustomers.filter((c) => Number(c.credit_limit || 0) > 0).length;
    const active = cachedStats?.active_customers ?? safeCustomers.filter((c) => Number(c.total_limit_used || 0) > 0).length;
    const repeat = cachedStats?.repeat_borrowers ?? safeCustomers.filter((c) => Number(c.loans_taken || 0) > 1).length;
    const arrears =
      cachedStats?.arrears_customers ??
      safeCustomers.filter((c) => Number(c.arrears_loan_balance || 0) > 0 || Boolean(c.in_arrears)).length;
    return { eligible, active, repeat, arrears };
  }, [safeCustomers, statistics]);

  const selectedScenarioSummary = useMemo(() => {
    if (!selectedGroup.startsWith('scenario:')) return null;
    const scenario = normalizeScenario(selectedGroup.replace('scenario:', ''));
    return scenarioRows.find((row) => normalizeScenario(row.label) === scenario) || null;
  }, [selectedGroup, scenarioRows]);

  useEffect(() => {
    const run = async () => {
      try {
        if (scenarioRowsCache.rows.length) {
          setScenarioRows(scenarioRowsCache.rows);
          setScenarioLoading(false);
        } else {
          setScenarioLoading(scenarioRows.length === 0);
        }
        setScenarioError(null);
        const cache_bust = String(Date.now());
        const fees = await getFeeSummary({ cache_bust });
        const rows = (fees?.test_table || []).filter(
          (row) => String(row.label).toLowerCase() !== 'total'
        );
        scenarioRowsCache.rows = rows;
        scenarioRowsCache.ts = Date.now();
        setScenarioRows(rows);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to load scenarios';
        setScenarioError(msg);
        // Keep last good data visible if refresh fails.
      } finally {
        setScenarioLoading(false);
      }
    };
    run();
  }, []);

  useEffect(() => {
    if (selectedGroup === 'all' && scenarioRows.length > 0) {
      setSelectedGroup(`scenario:${scenarioRows[0].label}`);
      setPage(1);
      setSelectedCustomerKey(null);
    }
  }, [scenarioRows, selectedGroup]);

  const filteredCustomers = useMemo(() => {
    const term = customerSearch.trim().toLowerCase();
    if (!term) return groupCustomers;
    return groupCustomers.filter((c) => {
      const name = `${c.first_name || ''} ${c.last_name || ''}`.trim().toLowerCase();
      return (
        name.includes(term) ||
        String(c.msisdn || '').includes(term) ||
        String(c.customer_id || '').toLowerCase().includes(term)
      );
    });
  }, [groupCustomers, customerSearch]);

  const sortedCustomers = useMemo(() => {
    return [...filteredCustomers].sort((a, b) => {
      const usedA = Number(a.total_limit_used || 0);
      const usedB = Number(b.total_limit_used || 0);
      return usedB - usedA;
    });
  }, [filteredCustomers]);

  const totalPages = useMemo(() => {
    if (itemsPerPage === 'all') return 1;
    return Math.max(1, Math.ceil(sortedCustomers.length / itemsPerPage));
  }, [sortedCustomers.length, itemsPerPage]);

  const pagedCustomers = useMemo(() => {
    if (itemsPerPage === 'all') return sortedCustomers;
    const start = (page - 1) * itemsPerPage;
    return sortedCustomers.slice(start, start + itemsPerPage);
  }, [sortedCustomers, itemsPerPage, page]);

  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [page, totalPages]);

  const selectedLoans = useMemo(() => {
    if (!selectedCustomer) return [];
    return loans;
  }, [loans, selectedCustomer]);

  const customerLoanTypes = useMemo(() => getLoanTypeCounts(selectedLoans), [selectedLoans]);
  const customerScenarioCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (selectedLoans.length) {
      selectedLoans.forEach((loan) => {
        const scenario = loan.payment_scenario || 'Unknown';
        counts[scenario] = (counts[scenario] || 0) + 1;
      });
      return counts;
    }
    (selectedCustomer?.payment_scenarios || []).forEach((scenario) => {
      const key = scenario || 'Unknown';
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [selectedLoans, selectedCustomer]);

  const sortedLoansForProfile = useMemo(() => {
    if (!selectedLoans.length) return [];
    return [...selectedLoans].sort((a, b) => {
      const aId = Number(a.instrument_id || 0);
      const bId = Number(b.instrument_id || 0);
      return aId - bId;
    });
  }, [selectedLoans]);
  const latestDisbursement = useMemo(() => {
    const dates = selectedLoans
      .map((loan) => loan.disbursed_at)
      .filter(Boolean)
      .map((d) => new Date(d as string))
      .filter((d) => d.toString() !== 'Invalid Date');
    if (dates.length) return new Date(Math.max(...dates.map((d) => d.getTime()))).toISOString();
    return selectedCustomer?.latest_disbursement_at || null;
  }, [selectedLoans, selectedCustomer]);

  const latestDisbursementLoan = useMemo(() => {
    const candidates = selectedLoans
      .map((loan) => {
        const t = loan.disbursed_at ? new Date(loan.disbursed_at).getTime() : NaN;
        return { loan, t };
      })
      .filter((x) => Number.isFinite(x.t));

    if (!candidates.length) return null;
    candidates.sort((a, b) => b.t - a.t);
    return candidates[0].loan;
  }, [selectedLoans]);

  const latestRepayment = useMemo(() => {
    const dates = selectedLoans
      .map((loan) => loan.initially_due_at)
      .filter(Boolean)
      .map((d) => new Date(d as string))
      .filter((d) => d.toString() !== 'Invalid Date');
    if (dates.length) return new Date(Math.max(...dates.map((d) => d.getTime()))).toISOString();
    return selectedCustomer?.latest_repayment_at || null;
  }, [selectedLoans, selectedCustomer]);

  const openLoanBalance = useMemo(() => {
    if (selectedLoans.length) {
      return selectedLoans.reduce((sum, loan) => {
        const status = String(loan.status || '').toLowerCase();
        const bal = Number(loan.balance || 0);
        if (status === 'open' && bal > 0) return sum + bal;
        return sum;
      }, 0);
    }
    return Number(selectedCustomer?.open_loan_balance || 0);
  }, [selectedLoans, selectedCustomer]);

  if (customersError) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-red-500">
        <p>Error loading customer data.</p>
        <p className="mt-2 text-xs text-red-400 max-w-xl text-center break-words">
          {customersError.message}
        </p>
      </div>
    );
  }

  if (customersLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-slate-200">
        <Loader2 className="animate-spin mb-4 text-slate-200" size={48} />
        <p className="font-medium text-slate-200">Loading customer data...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4">
            <div className="text-sm text-slate-300">
              {selectedGroup === 'eligible'
                ? 'Eligible Customers'
                : selectedGroup === 'active'
                ? 'Active Customers'
                : selectedGroup === 'repeat'
                ? 'Repeat Borrowers'
                : selectedGroup === 'arrears'
                ? 'Customers in Arrears'
                : selectedGroup.startsWith('scenario:')
                ? (
                    <>
                      <span className="text-slate-100 font-semibold">Payment Scenario</span>
                      <span>: {selectedGroup.replace('scenario:', '')}</span>
                    </>
                  )
                : scenarioRows.length
                ? (
                    <>
                      <span className="text-slate-100 font-semibold">Payment Scenario</span>
                      <span>: {scenarioRows[0].label}</span>
                    </>
                  )
                : 'Customers'}
            </div>
            {selectedScenarioSummary ? null : null}
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search by name, msisdn, or customer ID"
              className="w-full bg-slate-900/40 border border-slate-700 rounded px-3 py-2 text-sm text-slate-200 placeholder-slate-400"
            />
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>Show</span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  const val = e.target.value === 'all' ? 'all' : Number(e.target.value);
                  setItemsPerPage(val as number | 'all');
                  setPage(1);
                }}
                className="bg-slate-900/40 border border-slate-700 rounded px-2 py-1 text-slate-200"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value="all">All</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-600/40 bg-slate-900/30">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-800/90 backdrop-blur border-b border-slate-600/40">
                <tr className="text-left text-slate-200">
                  <th className="py-2 px-3 font-semibold">Name</th>
                  <th className="py-2 px-3 font-semibold">Phone</th>
                  <th className="py-2 px-3 font-semibold text-right">Loans Taken</th>
                  <th className="py-2 px-3 font-semibold text-right">Credit Limit</th>
                  <th className="py-2 px-3 font-semibold text-right">Recent Used Limit</th>
                </tr>
              </thead>
              <tbody>
                {pagedCustomers.map((customer) => {
                  const isSelected = selectedCustomerKey === String(customer.customer_id || customer.id);
                  return (
                    <tr
                      key={String(customer.customer_id || customer.id)}
                      className={`border-b border-slate-700/40 cursor-pointer ${
                        isSelected ? 'bg-slate-700/70' : 'hover:bg-slate-800/60'
                      }`}
                      onClick={() => setSelectedCustomerKey(String(customer.customer_id || customer.id))}
                    >
                      <td className="py-2 px-3 whitespace-nowrap text-slate-100">
                        {(customer.first_name || '') + ' ' + (customer.last_name || '')}
                      </td>
                      <td className="py-2 px-3 text-slate-200">{customer.msisdn || 'N/A'}</td>
                      <td className="py-2 px-3 text-right text-slate-200">
                        {Number(customer.loans_taken || 0)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-200">{formatNumber(Number(customer.credit_limit || 0), 0)}</td>
                      <td className="py-2 px-3 text-right text-slate-200">
                        {formatNumber(Number(customer.total_limit_used || 0), 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between mt-3 text-xs text-slate-400">
            <div>
              {sortedCustomers.length.toLocaleString()} customers
            </div>
            {itemsPerPage !== 'all' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2 py-1 rounded bg-slate-900/40 border border-slate-700 hover:bg-slate-800/60"
                  disabled={page <= 1}
                >
                  Prev
                </button>
                <span>
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2 py-1 rounded bg-slate-900/40 border border-slate-700 hover:bg-slate-800/60"
                  disabled={page >= totalPages}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-slate-100 mb-3">Customer Groups</h3>
          <div className="space-y-2 text-sm text-slate-300">
            <button
              type="button"
              onClick={() => {
                setSelectedGroup('eligible');
                setPage(1);
                setSelectedCustomerKey(null);
              }}
              className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 ${
                selectedGroup === 'eligible'
                  ? 'bg-bk-blue/20 border-bk-blue'
                  : 'bg-slate-900/40 border-slate-700 hover:bg-slate-800/50'
              }`}
            >
              <span>Eligible Customers</span>
              <span className="text-slate-100 font-semibold">
                {groupCounts.eligible.toLocaleString()}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedGroup('active');
                setPage(1);
                setSelectedCustomerKey(null);
              }}
              className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 ${
                selectedGroup === 'active'
                  ? 'bg-bk-blue/20 border-bk-blue'
                  : 'bg-slate-900/40 border-slate-700 hover:bg-slate-800/50'
              }`}
            >
              <span>Active Customers</span>
              <span className="text-slate-100 font-semibold">
                {groupCounts.active.toLocaleString()}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedGroup('repeat');
                setPage(1);
                setSelectedCustomerKey(null);
              }}
              className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 ${
                selectedGroup === 'repeat'
                  ? 'bg-bk-blue/20 border-bk-blue'
                  : 'bg-slate-900/40 border-slate-700 hover:bg-slate-800/50'
              }`}
            >
              <span>Repeat Borrowers</span>
              <span className="text-slate-100 font-semibold">
                {groupCounts.repeat.toLocaleString()}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedGroup('arrears');
                setPage(1);
                setSelectedCustomerKey(null);
              }}
              className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 ${
                selectedGroup === 'arrears'
                  ? 'bg-bk-blue/20 border-bk-blue'
                  : 'bg-slate-900/40 border-slate-700 hover:bg-slate-800/50'
              }`}
            >
              <span>Customers in Arrears</span>
              <span className="text-slate-100 font-semibold">
                {groupCounts.arrears.toLocaleString()}
              </span>
            </button>
          </div>
          <h3 className="mt-5 text-sm font-semibold text-slate-100">Payment Scenarios</h3>
          {(scenarioRows.length > 0 || Object.keys(scenarioCounts).length > 0) ? (
            <div className="mt-3 space-y-2 text-sm text-slate-300">
              {scenarioLoading && scenarioRows.length === 0 ? (
                <div className="text-xs text-slate-400">Loading scenarios...</div>
              ) : scenarioRows.length > 0 ? (
                scenarioRows.map((row) => {
                  const scenario = row.label;
                  const count = row.customers || 0;
                  return (
                    <button
                      key={scenario}
                      type="button"
                      onClick={() => {
                        setSelectedGroup(`scenario:${scenario}`);
                        setPage(1);
                        setSelectedCustomerKey(null);
                      }}
                      className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 ${
                        selectedGroup === `scenario:${scenario}`
                          ? 'bg-bk-blue/20 border-bk-blue'
                          : 'bg-slate-900/40 border-slate-700 hover:bg-slate-800/50'
                      }`}
                    >
                      <span>{scenario}</span>
                      <span className="text-slate-100 font-semibold">{Number(count).toLocaleString()}</span>
                    </button>
                  );
                })
              ) : (
                Object.entries(scenarioCounts)
                  .sort((a, b) => Number(b[1]) - Number(a[1]))
                  .map(([scenario, count]) => (
                    <button
                      key={scenario}
                      type="button"
                      onClick={() => {
                        setSelectedGroup(`scenario:${scenario}`);
                        setPage(1);
                        setSelectedCustomerKey(null);
                      }}
                      className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 ${
                        selectedGroup === `scenario:${scenario}`
                          ? 'bg-bk-blue/20 border-bk-blue'
                          : 'bg-slate-900/40 border-slate-700 hover:bg-slate-800/50'
                      }`}
                    >
                      <span>{scenario}</span>
                      <span className="text-slate-100 font-semibold">{count.toLocaleString()}</span>
                    </button>
                  ))
              )}
              {scenarioError && (
                <div className="text-xs text-amber-300">{scenarioError}</div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-400 mt-2">No payment scenarios available.</div>
          )}
        </Card>
      </div>
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-3xl rounded-xl bg-slate-900 border border-slate-700 shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
              <div>
                <p className="text-xs text-slate-400">Customer Details</p>
                <h4 className="text-lg font-semibold text-slate-100">
                  {(selectedCustomer.first_name || '') + ' ' + (selectedCustomer.last_name || '')}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerKey(null)}
                className="text-slate-400 hover:text-slate-200"
              >
                Close
              </button>
            </div>
            <div className="px-6 py-4 text-sm text-slate-300 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="text-slate-400">Phone</div>
                <div className="text-slate-100">{selectedCustomer.msisdn || 'N/A'}</div>
              </div>
              <div>
                <div className="text-slate-400">Gender / Age</div>
                <div className="text-slate-100">
                  {selectedCustomer.gender || 'Unknown'} / {selectedCustomer.age ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Customer ID</div>
                <div className="text-slate-100">{selectedCustomer.customer_id || selectedCustomer.id}</div>
              </div>
              <div>
                <div className="text-slate-400">Payment Scenario</div>
                <div className="text-slate-100">{selectedCustomer.payment_scenario || 'Unknown'}</div>
              </div>
              <div>
                <div className="text-slate-400">Payment Scenarios (by loan)</div>
                <div className="text-slate-100">
                  {Object.keys(customerScenarioCounts).length
                    ? Object.entries(customerScenarioCounts)
                        .map(([scenario, count]) => `${scenario} (${count})`)
                        .join(', ')
                    : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Loans taken</div>
                <div className="text-slate-100">
                  {selectedLoans.length || Number(selectedCustomer.loans_taken || 0)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">In Arrears</div>
                <div className="text-slate-100">
                  {selectedCustomer.in_arrears ? 'Yes' : 'No'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Loan types</div>
                <div className="text-slate-100">
                  {Object.keys(customerLoanTypes).length > 0
                    ? Object.entries(customerLoanTypes)
                        .map(([type, count]) => `${type} (${count})`)
                        .join(', ')
                    : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Latest Disbursement</div>
                <div className="text-slate-100">{formatDate(latestDisbursement)}</div>
              </div>
              <div>
                <div className="text-slate-400">Last Disbursement Amount</div>
                <div className="flex items-center justify-between gap-3 text-slate-100">
                  <span>
                    {latestDisbursementLoan
                      ? formatNumber(Number(latestDisbursementLoan.amount || 0), 0)
                      : formatNumber(Number(selectedCustomer.last_disbursement_amount || 0), 0)}
                  </span>
                  <span className="text-slate-300">
                    Credit Limit: {formatNumber(Number(selectedCustomer.credit_limit || 0), 0)}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-slate-400">Latest Repayment Date</div>
                <div className="text-slate-100">{formatDate(latestRepayment)}</div>
              </div>
              <div>
                <div className="text-slate-400">Open Loan Balance</div>
                <div className="text-slate-100">{formatNumber(openLoanBalance, 0)}</div>
              </div>
            </div>
            <div className="px-6 pb-6">
              <div className="text-sm font-semibold text-slate-300 mb-2">Loan Payment Scenarios</div>
              {sortedLoansForProfile.length ? (
                <div className="overflow-x-auto rounded-lg border border-slate-700/60 bg-slate-900/40">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-slate-800/90 backdrop-blur border-b border-slate-700/60">
                      <tr className="text-left text-slate-200">
                        <th className="py-2 px-3 font-semibold">Instrument</th>
                        <th className="py-2 px-3 font-semibold">Disbursed</th>
                        <th className="py-2 px-3 font-semibold text-right">Amount</th>
                        <th className="py-2 px-3 font-semibold">Status</th>
                        <th className="py-2 px-3 font-semibold">Payment Scenario</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedLoansForProfile.map((loan) => (
                        <tr
                          key={String(loan.instrument_id)}
                          className="border-b border-slate-700/40 text-slate-200/90"
                        >
                          <td className="py-2 px-3 whitespace-nowrap">{loan.instrument_number || loan.instrument_id}</td>
                          <td className="py-2 px-3">{formatDate(loan.disbursed_at)}</td>
                          <td className="py-2 px-3 text-right">{formatNumber(Number(loan.amount || 0), 0)}</td>
                          <td className="py-2 px-3">{formatStatus(String(loan.status || ''))}</td>
                          <td className="py-2 px-3">{loan.payment_scenario || 'Unknown'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-xs text-slate-400">No loan scenarios available for this customer.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
