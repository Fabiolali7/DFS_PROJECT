/**
 * Overview stats wrapper
 * Loads dfs_data-derived statistics for the Overview page.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { OverviewCharts } from './OverviewCharts';
import { useCustomerStatistics } from '../../hooks';
import { Loader2 } from 'lucide-react';
import { getDisbursementTrend, getFeeSummary } from '../../services/customers.service';

interface FilterableChartsProps {
  dateRange?: 'week' | '2week' | 'month' | 'year' | '';
}

const trendCache = new Map<string, Array<{ date: string; volume: number; value: number }>>();
const feeCache = new Map<string, {
  by_tenor: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
  by_gender: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
  by_province: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
  by_age: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
  payment_scenarios: Array<{ label: string; customers: number; loans?: number; repayment: number; repayment_percentage: number; earned: number }>;
  test_table: Array<{ label: string; customers: number; loans?: number; repayment: number; repayment_percentage: number; earned: number }>;
}>();

export const FilterableCharts: React.FC<FilterableChartsProps> = ({ dateRange = '' }) => {
  const statsFilters = useMemo(
    () => ({
      date_range: dateRange || undefined,
    }),
    [dateRange]
  );
  const { statistics, isLoading, isRefreshing, error } = useCustomerStatistics(true, statsFilters);
  const [trendDateRange, setTrendDateRange] = useState<'week' | '2week' | 'month' | 'year' | ''>('week');
  const trendFilters = useMemo(
    () => ({
      date_range: trendDateRange || undefined,
    }),
    [trendDateRange]
  );
  const [trendData, setTrendData] = useState<Array<{ date: string; volume: number; value: number }>>([]);
  const [trendLoading, setTrendLoading] = useState(true);
  const [trendError, setTrendError] = useState<string | null>(null);
  const [feeSummary, setFeeSummary] = useState<{
    by_tenor: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
    by_gender: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
    by_province: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
    by_age: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
    payment_scenarios: Array<{ label: string; customers: number; loans?: number; repayment: number; repayment_percentage: number; earned: number }>;
    test_table: Array<{ label: string; customers: number; loans?: number; repayment: number; repayment_percentage: number; earned: number }>;
  } | null>(null);
  const [feeLoading, setFeeLoading] = useState(true);
  const [feeError, setFeeError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      try {
        const trendKey = JSON.stringify(trendFilters);
        const feeKey = JSON.stringify(statsFilters);
        const cachedTrend = trendCache.get(trendKey);
        const cachedFee = feeCache.get(feeKey);

        if (cachedTrend) {
          setTrendData(cachedTrend);
          setTrendLoading(false);
        } else {
          setTrendLoading(trendData.length === 0);
        }
        if (cachedFee) {
          setFeeSummary(cachedFee);
          setFeeLoading(false);
        } else {
          setFeeLoading(!feeSummary);
        }
        setTrendError(null);
        setFeeError(null);
        const cache_bust = String(Date.now());
        const [trend, fees] = await Promise.all([
          getDisbursementTrend({ ...trendFilters, cache_bust }),
          getFeeSummary({ ...statsFilters, cache_bust }),
        ]);
        const trendValue = trend || [];
        const feeValue = fees || null;
        trendCache.set(trendKey, trendValue);
        if (feeValue) feeCache.set(feeKey, feeValue);
        setTrendData(trendValue);
        setFeeSummary(feeValue);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to load charts';
        setTrendError(msg);
        setFeeError(msg);
        // Keep last good data visible if refresh fails.
      } finally {
        setTrendLoading(false);
        setFeeLoading(false);
      }
    };
    run();
  }, [statsFilters, trendFilters]);

  useEffect(() => {
    if (dateRange) {
      setTrendDateRange(dateRange);
    }
  }, [dateRange]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-red-500">
        <p>Error loading data: {error.message}</p>
      </div>
    );
  }

  if (isLoading && !statistics) {
    return (
      <div className="flex items-center justify-center h-48 text-slate-400">
        <Loader2 className="animate-spin mr-2" size={20} />
        Loading overview...
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {(trendError || feeError) && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          Refresh failed. Showing last loaded charts and tables.
        </div>
      )}
      <OverviewCharts
        statistics={statistics}
        isLoading={isLoading && !statistics}
        disbursementTrend={trendData}
        disbursementTrendLoading={trendLoading}
        disbursementTrendError={trendError && trendData.length === 0 ? trendError : null}
        trendDateRange={trendDateRange}
        onTrendDateRangeChange={setTrendDateRange}
        feeSummary={feeSummary}
        feeSummaryLoading={feeLoading}
        feeSummaryError={feeError && !feeSummary ? feeError : null}
      />
    </div>
  );
};
