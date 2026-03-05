import React, { useMemo, useState } from 'react';
import { KPICard } from '../molecules/KPICard';
import { Users, UserRoundCheck, CheckCircle, Activity, DollarSign, Percent, AlertCircle, TrendingUp, BadgeDollarSign } from 'lucide-react';
import { Card } from '../atoms/Card';
import { 
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  LabelList,
  Bar,
} from 'recharts';

interface OverviewChartsProps {
  statistics?: {
    total_customers: number;
    eligible_customers: number;
    active_customers: number;
    repeat_borrowers?: number;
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
  isLoading?: boolean;
  disbursementTrend?: Array<{ date: string; volume: number; value: number }>;
  disbursementTrendLoading?: boolean;
  disbursementTrendError?: string | null;
  trendDateRange?: 'week' | '2week' | 'month' | 'year' | '';
  onTrendDateRangeChange?: (range: 'week' | '2week' | 'month' | 'year' | '') => void;
  feeSummary?: {
    by_tenor: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
    by_gender: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
    by_province: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
    by_age?: Array<{ label: string; customers: number; loans?: number; disbursed: number; earned: number; expected: number }>;
    payment_scenarios?: Array<{ label: string; customers: number; loans?: number; repayment: number; repayment_percentage: number; earned: number }>;
  } | null;
  feeSummaryLoading?: boolean;
  feeSummaryError?: string | null;
}

const formatNumber = (value: number, decimals = 0) => {
  const n = Number(value || 0);
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

const formatCompact = (value: number, decimals = 2) => {
  const n = Number(value || 0);
  const abs = Math.abs(n);
  const formatWithSuffix = (val: number, suffix: string) => {
    const fixed = val.toFixed(decimals);
    const trimmed = fixed.replace(/\.?0+$/, '');
    return `${trimmed}${suffix}`;
  };
  if (abs >= 1_000_000_000) return formatWithSuffix(n / 1_000_000_000, 'Bln');
  if (abs >= 1_000_000) return formatWithSuffix(n / 1_000_000, 'M');
  if (abs >= 1_000) return formatWithSuffix(n / 1_000, 'K');
  return n.toLocaleString('en-US');
};

const compactTitle = (title: string) =>
  title.replace(/\bTotal\b/g, 'Tot').replace(/\bAmount\b/g, 'Amt');

export const OverviewCharts: React.FC<OverviewChartsProps> = ({ 
  statistics,
  isLoading = false,
  disbursementTrend = [],
  disbursementTrendLoading = false,
  disbursementTrendError = null,
  trendDateRange = 'week',
  onTrendDateRangeChange,
  feeSummary = null,
  feeSummaryLoading = false,
  feeSummaryError = null,
}) => {
  const stats = useMemo(() => {
    const totalCustomersBase = 5_800_000;
    const totalCustomersBaseLabel = `${(totalCustomersBase / 1_000_000).toFixed(1)}M`;
    const eligibleCustomers = statistics?.eligible_customers ?? 0;
    const activeCustomers = statistics?.active_customers ?? 0;
    const activeEligiblePercent =
      eligibleCustomers > 0 ? (activeCustomers / eligibleCustomers) * 100 : 0;
    const totalCustomers = statistics?.total_customers ?? 0;
    const bkStaffPercent = totalCustomersBase > 0 ? (totalCustomers / totalCustomersBase) * 100 : 0;
    const eligibleTotalPercent = totalCustomers > 0 ? (eligibleCustomers / totalCustomers) * 100 : 0;
    const totalDisbursement = statistics?.total_disbursement ?? 0;
    const outstandingAmount = statistics?.outstanding_amount ?? 0;
    const outstandingDisbursementPercent = totalDisbursement > 0 ? (outstandingAmount / totalDisbursement) * 100 : 0;
    
    return {
      totalCustomers,
      totalCustomersBase,
      totalCustomersBaseLabel,
      bkStaffPercent,
      eligibleCustomers,
      activeCustomers,
      activeEligiblePercent,
      eligibleTotalPercent,
      totalDisbursement,
      totalRepayment: statistics?.total_repayment ?? 0,
      repaymentPercentage: statistics?.repayment_percentage ?? 0,
      outstandingAmount,
      outstandingDisbursementPercent,
      pastDueAmount: statistics?.past_due_amount ?? 0,
      arrearsCustomers: statistics?.arrears_customers ?? 0,
      totalFees: statistics?.total_fees ?? 0,
      avgDisbursement: statistics?.avg_disbursement ?? 0,
      last7: statistics?.last_7_days ?? null,
    };
  }, [statistics]);

  const totalLoansForTicket = useMemo(() => {
    const rows = feeSummary?.by_tenor || [];
    const totalRow = rows.find((r) => String(r.label).trim().toLowerCase() === 'total');
    if (totalRow && totalRow.loans !== undefined) {
      return Number(totalRow.loans || 0);
    }
    return rows
      .filter((r) => String(r.label).trim().toLowerCase() !== 'total')
      .reduce((acc, r) => acc + Number((r as any).loans || 0), 0);
  }, [feeSummary]);

  const ticketSize = useMemo(() => {
    return totalLoansForTicket > 0 ? stats.totalDisbursement / totalLoansForTicket : 0;
  }, [stats.totalDisbursement, totalLoansForTicket]);

  const ticketSizePercent = useMemo(() => {
    return stats.totalDisbursement > 0 ? (ticketSize / stats.totalDisbursement) * 100 : 0;
  }, [stats.totalDisbursement, ticketSize]);

  const [summaryView, setSummaryView] = useState<'tenor' | 'gender' | 'province' | 'age'>('tenor');
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});
  const summaryRows = useMemo(() => {
    if (!feeSummary) return [];
    if (summaryView === 'gender') return feeSummary.by_gender || [];
    if (summaryView === 'province') return feeSummary.by_province || [];
    if (summaryView === 'age') {
      const rows = feeSummary.by_age || [];
      const order = ['<18', '18-24', '25-34', '35-44', '45-54', '55+', 'Unknown'];
      const idx = (label: any) => {
        const s = String(label ?? '').trim();
        const i = order.indexOf(s);
        return i === -1 ? order.length : i;
      };
      return [...rows].sort((a, b) => idx(a.label) - idx(b.label));
    }
    return feeSummary.by_tenor || [];
  }, [feeSummary, summaryView]);

  const summaryWithTotal = useMemo(() => {
    if (!summaryRows.length) return [];
    // Backend now returns a proper "Total" row (with DISTINCT customer count).
    const hasTotal = summaryRows.some((r) => String(r.label).trim().toLowerCase() === 'total');
    if (hasTotal) return summaryRows;
    const total = {
      label: 'Total',
      customers: summaryRows.reduce((acc, row) => acc + (row.customers || 0), 0),
      disbursed: summaryRows.reduce((acc, row) => acc + (row.disbursed || 0), 0),
      earned: summaryRows.reduce((acc, row) => acc + (row.earned || 0), 0),
      expected: summaryRows.reduce((acc, row) => acc + (row.expected || 0), 0),
    };
    return [...summaryRows, total];
  }, [summaryRows]);

  const trendChartData = useMemo(() => {
    return (disbursementTrend || []).map((row) => ({
      name: row.date,
      Volume: Number(row.volume || 0),
      Value: Number(row.value || 0),
    }));
  }, [disbursementTrend]);

  const insights = useMemo(() => {
    const pickTop = (rows: Array<{ label: string; disbursed: number; earned: number; expected: number; loans?: number }>) => {
      const filtered = (rows || []).filter(
        (r) => String(r.label ?? '').trim().toLowerCase() !== 'total'
      );
      if (!filtered.length) return null;
      return filtered.reduce((best, row) => (row.disbursed > best.disbursed ? row : best), filtered[0]);
    };

    const topType = feeSummary ? pickTop(feeSummary.by_tenor || []) : null;
    const topProvince = feeSummary ? pickTop(feeSummary.by_province || []) : null;

    const totalRow = summaryWithTotal.find((row) => String(row.label).toLowerCase() === 'total');
    const earnedTotal = Number(totalRow?.earned || 0);
    const expectedTotal = Number(totalRow?.expected || 0);
    const disbursedTotal = Number(totalRow?.disbursed || 0);
    const earnedShare =
      earnedTotal + expectedTotal > 0
        ? (earnedTotal / (earnedTotal + expectedTotal)) * 100
        : 0;

    const peakDay = trendChartData.reduce(
      (best, row) => (row.Value > best.Value ? row : best),
      trendChartData[0] || { name: 'N/A', Value: 0 }
    );

    return {
      topType,
      topProvince,
      earnedShare,
      topTypeShare: disbursedTotal > 0 && topType ? (topType.disbursed / disbursedTotal) * 100 : 0,
      topProvinceShare: disbursedTotal > 0 && topProvince ? (topProvince.disbursed / disbursedTotal) * 100 : 0,
      peakDay,
    };
  }, [feeSummary, summaryWithTotal, trendChartData]);

  const trendForecast = useMemo(() => {
    const compute = (series: Array<number>) => {
      const n = series.length;
      if (n < 2) return null;
      const xs = series.map((_, i) => i);
      const sumX = xs.reduce((a, b) => a + b, 0);
      const sumY = series.reduce((a, b) => a + b, 0);
      const sumXX = xs.reduce((a, b) => a + b * b, 0);
      const sumXY = xs.reduce((a, b, i) => a + b * series[i], 0);
      const denom = n * sumXX - sumX * sumX;
      if (denom === 0) return null;
      const slope = (n * sumXY - sumX * sumY) / denom;
      const intercept = (sumY - slope * sumX) / n;
      const nextX = n;
      const nextY = slope * nextX + intercept;
      const meanY = sumY / n;
      const ssTot = series.reduce((a, y) => a + (y - meanY) * (y - meanY), 0);
      const ssRes = series.reduce((a, y, i) => {
        const yHat = slope * xs[i] + intercept;
        return a + (y - yHat) * (y - yHat);
      }, 0);
      const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
      return { nextY, r2: Math.max(0, Math.min(1, r2)) };
    };

    const values = trendChartData.map((row) => Number(row.Value || 0));
    const volumes = trendChartData.map((row) => Number(row.Volume || 0));
    const valueModel = compute(values);
    const volumeModel = compute(volumes);
    if (!valueModel || !volumeModel) return null;
    return {
      nextValue: valueModel.nextY,
      nextVolume: volumeModel.nextY,
      valueR2: valueModel.r2,
      volumeR2: volumeModel.r2,
    };
  }, [trendChartData]);

  const trendRangeSummary = useMemo(() => {
    if (!trendChartData.length) return null;
    const totalLoans = trendChartData.reduce((acc, row) => acc + Number(row.Volume || 0), 0);
    const totalDisbursed = trendChartData.reduce((acc, row) => acc + Number(row.Value || 0), 0);
    return { totalLoans, totalDisbursed };
  }, [trendChartData]);

  const trendRangeLabel = useMemo(() => {
    if (trendDateRange === 'week') return 'Last 7 Days Performance';
    if (trendDateRange === '2week') return 'Last 14 Days Performance';
    if (trendDateRange === 'month') return 'Last 1 Month Performance';
    if (trendDateRange === 'year') return 'Last 1 Year Performance';
    return 'All Time Performance';
  }, [trendDateRange]);

  return (
    <div className="space-y-3 animate-fade-in pb-4">
      <section>
        <Card className="p-2">
          <style>{`
            @keyframes dashboard-ticker {
              0% { transform: translateX(0); }
              100% { transform: translateX(-50%); }
            }
          `}</style>
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-[11px] font-semibold text-slate-500">{trendRangeLabel}</h3>
            {trendDateRange === 'week' && stats.last7 && (
              <span className="text-[10px] text-slate-400">
                {stats.last7.start_date} to {stats.last7.end_date}
              </span>
            )}
          </div>
          <div className="overflow-hidden rounded-lg border border-slate-200/10 bg-slate-900/40">
            <div
              className="flex whitespace-nowrap gap-4 py-1.5 px-3 text-[11px] text-slate-200"
              style={{
                animation: stats.last7 ? 'dashboard-ticker 18s linear infinite' : undefined,
                width: 'max-content',
              }}
            >
              {trendDateRange === 'week' && stats.last7 ? (
                <>
                  <span className="font-semibold">
                    Total loans: {stats.last7.total_loans.toLocaleString()}
                  </span>
                  <span>Disbursed: {formatNumber(stats.last7.total_disbursement, 0)}</span>
                  <span>Repayment: {formatNumber(stats.last7.total_repayment, 0)}</span>
                  <span>Fees collected: {formatNumber(stats.last7.total_fees, 0)}</span>
                  <span>Repayment %: {stats.last7.repayment_percentage.toFixed(1)}%</span>
                </>
              ) : trendRangeSummary ? (
                <>
                  <span className="font-semibold">
                    Total loans: {trendRangeSummary.totalLoans.toLocaleString()}
                  </span>
                  <span>Disbursed: {formatNumber(trendRangeSummary.totalDisbursed, 0)}</span>
                </>
              ) : (
                <span className="text-slate-400">No performance data available.</span>
              )}
            </div>
          </div>
        </Card>
      </section>
      <section>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-10 gap-1.5">
          <KPICard 
            title={compactTitle("Total Customer Base")}
            value={stats.totalCustomersBaseLabel} 
            icon={Users} 
            isLoading={isLoading}
            subtext="momo user"
          />
          <KPICard
            title={compactTitle("Total Bk Loan Customers")}
            value={formatCompact(stats.totalCustomers)}
            icon={UserRoundCheck}
            isLoading={isLoading}
            percentageBadge={stats.bkStaffPercent.toFixed(1)}
          />
          <KPICard
            title="Eligible Customers"
            value={formatCompact(stats.eligibleCustomers)}
            icon={CheckCircle}
            isLoading={isLoading}
            iconColor="green"
            percentageBadge={stats.eligibleTotalPercent.toFixed(1)}
          />
          <KPICard 
            title="Active Customers" 
            value={formatCompact(stats.activeCustomers)}
            icon={Activity} 
            isLoading={isLoading}
            percentageBadge={stats.activeEligiblePercent.toFixed(1)}
          />
          <KPICard 
            title={compactTitle("Total Disbursement")}
            value={formatCompact(stats.totalDisbursement)}
            icon={DollarSign}
            isLoading={isLoading}
          />
          <KPICard 
            title={compactTitle("Total Repayment")}
            value={formatCompact(stats.totalRepayment)}
            icon={Percent}
            isLoading={isLoading}
            percentageBadge={stats.repaymentPercentage.toFixed(1)}
          />
          <KPICard 
            title={compactTitle("Outstanding Amount")}
            value={formatCompact(stats.outstandingAmount)}
            icon={AlertCircle}
            isLoading={isLoading}
            iconColor="red"
            percentageBadge={stats.outstandingDisbursementPercent.toFixed(1)}
          />
          <KPICard 
            title={compactTitle("Amount in Arrears")}
            value={formatCompact(stats.pastDueAmount)}
            icon={TrendingUp}
            isLoading={isLoading}
            subtext={`Users in arrears: ${stats.arrearsCustomers.toLocaleString()}`}
          />
          <KPICard 
            title="Collected Fees"
            value={formatCompact(stats.totalFees)}
            icon={BadgeDollarSign}
            isLoading={isLoading}
          />
          <KPICard 
            title="Avg Disbursement"
            value={formatCompact(stats.avgDisbursement)}
            icon={DollarSign} 
            isLoading={isLoading}
            subtext={
              totalLoansForTicket > 0
                ? `Ticket size: ${formatNumber(ticketSize, 0)} (${ticketSizePercent.toFixed(1)}%)`
                : 'Ticket size: N/A'
            }
          />
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-slate-500">Loan Issued Over Time</h3>
            <div className="flex items-center gap-2">
              <select
                className="bg-slate-100/10 text-slate-300 text-[10px] rounded px-2 py-1 border border-slate-200/10"
                value={trendDateRange}
                onChange={(e) => onTrendDateRangeChange?.(e.target.value as any)}
              >
                <option value="week">Last 7 days</option>
                <option value="2week">Last 14 days</option>
                <option value="month">Last 1 month</option>
                <option value="year">Last 1 year</option>
                <option value="">All</option>
              </select>
              <button
                type="button"
                className="text-[10px] px-2 py-1 rounded bg-slate-100/10 text-slate-300 hover:bg-slate-100/20"
                onClick={() => setHiddenSeries({})}
              >
                Show all
              </button>
            </div>
          </div>
          {disbursementTrendLoading ? (
            <div className="h-72 flex items-center justify-center text-slate-400">Loading chart...</div>
          ) : disbursementTrendError ? (
            <div className="h-72 flex items-center justify-center text-red-400">{disbursementTrendError}</div>
          ) : trendChartData.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-slate-400">No disbursement data</div>
          ) : (
            <div className="h-72">
                <ResponsiveContainer>
                <ComposedChart data={trendChartData} margin={{ top: 28, right: 20, left: 12, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
                  <XAxis dataKey="name" angle={-45} textAnchor="end" height={50} />
                  <YAxis
                    yAxisId="value"
                    tickFormatter={(val) => formatNumber(val as number, 0)}
                    />
                    <YAxis 
                    yAxisId="volume"
                    orientation="right"
                    tickFormatter={(val) => formatNumber(val as number, 0)}
                    />
                    <Tooltip 
                    formatter={(value: any, name: string) => [formatNumber(Number(value), 0), name]}
                    labelFormatter={(label) => `Date: ${label}`}
                  />
                  <Legend
                    verticalAlign="top"
                    align="center"
                    wrapperStyle={{ paddingBottom: 8 }}
                    onClick={(payload) => {
                      if (!payload || !payload.dataKey) return;
                      const key = String(payload.dataKey);
                      setHiddenSeries((prev) => ({ ...prev, [key]: !prev[key] }));
                    }}
                  />
                  {!hiddenSeries['Value'] && (
                    <Bar
                      dataKey="Value"
                      yAxisId="value"
                      fill="#60a5fa"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="Value"
                        position="top"
                        offset={6}
                        fontSize={10}
                        fill="#e2e8f0"
                        formatter={(val: any) => formatNumber(Number(val), 0)}
                      />
                    </Bar>
                  )}
                  {!hiddenSeries['Volume'] && (
                    <Line
                      type="monotone"
                      dataKey="Volume"
                      yAxisId="volume"
                      stroke="#34d399"
                      strokeWidth={2}
                      dot={{ r: 2 }}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="Volume"
                        position="top"
                        offset={6}
                        fontSize={10}
                        fill="#e2e8f0"
                        formatter={(val: any) => formatNumber(Number(val), 0)}
                      />
                    </Line>
                  )}
                </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-slate-500">Collected Fees vs Expected</h3>
                <div className="flex items-center gap-1">
                  {([
                { id: 'tenor', label: 'By Type' },
                    { id: 'gender', label: 'By Gender' },
                    { id: 'province', label: 'By Province' },
                { id: 'age', label: 'By Age Group' },
              ] as Array<{ id: 'tenor' | 'gender' | 'province' | 'age'; label: string }>).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                  onClick={() => setSummaryView(t.id)}
                      className={`px-2 py-1 rounded text-[10px] font-semibold transition-colors ${
                    summaryView === t.id
                          ? 'bg-bk-blue text-white'
                          : 'bg-slate-100/10 text-slate-300 hover:bg-slate-100/20'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

          {feeSummaryLoading ? (
            <div className="h-72 flex items-center justify-center text-slate-400">Loading table...</div>
          ) : feeSummaryError ? (
            <div className="h-72 flex items-center justify-center text-red-400">{feeSummaryError}</div>
          ) : summaryWithTotal.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-slate-400">No summary data</div>
          ) : (
            <div className="rounded-lg border border-slate-200/10">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-slate-900/60 backdrop-blur border-b border-slate-200/10">
                        <tr className="text-left text-slate-400">
                          <th className="py-2 px-3 font-semibold">
                      {summaryView === 'gender'
                        ? 'Gender'
                        : summaryView === 'province'
                        ? 'Province'
                        : summaryView === 'age'
                        ? 'Age Group'
                        : 'Loan Type'}
                          </th>
                          <th className="py-2 px-3 font-semibold text-right">Customers</th>
                          <th className="py-2 px-3 font-semibold text-right">Loans</th>
                          <th className="py-2 px-3 font-semibold text-right">Disbursed</th>
                          <th className="py-2 px-3 font-semibold text-right">Collected Fees</th>
                          <th className="py-2 px-3 font-semibold text-right">Expected</th>
                        </tr>
                      </thead>
                      <tbody>
                  {summaryWithTotal.map((row, idx) => {
                    const isTotal = String(row.label).toLowerCase() === 'total';
                          return (
                            <tr
                        key={`${row.label}-${idx}`}
                              className={`border-b border-slate-200/5 ${
                                isTotal
                                  ? 'font-semibold text-slate-100 bg-slate-800/50 border-t border-slate-200/10'
                                  : 'text-slate-200/90'
                              }`}
                            >
                        <td className="py-2 px-3 whitespace-nowrap">{row.label}</td>
                        <td className="py-2 px-3 text-right">{Number(row.customers || 0).toLocaleString()}</td>
                        <td className="py-2 px-3 text-right">{Number((row as any).loans || 0).toLocaleString()}</td>
                        <td className="py-2 px-3 text-right">{formatNumber(Number(row.disbursed || 0), 0)}</td>
                        <td className="py-2 px-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <span>{formatNumber(Number(row.earned || 0), 0)}</span>
                            <span className="text-[10px] text-slate-400">
                              {Number(row.earned || 0) + Number(row.expected || 0) > 0
                                ? `(${((Number(row.earned || 0) / (Number(row.earned || 0) + Number(row.expected || 0))) * 100).toFixed(1)}%)`
                                : '(0.0%)'}
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right">{formatNumber(Number(row.expected || 0), 2)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
        </Card>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <Card className="p-3">
          <h3 className="text-xs font-semibold text-slate-500 mb-2">Business Insights</h3>
          <div className="space-y-1.5 text-[11px] text-slate-300">
            <p>
              <span className="text-slate-400">Top loan type by value:</span>{' '}
              <span className="text-slate-100">
                {insights.topType ? insights.topType.label : 'N/A'}
              </span>
              {insights.topType && (
                <span className="text-slate-400 ml-2">
                  ({Number(insights.topType.loans || 0).toLocaleString()} loans, {insights.topTypeShare.toFixed(1)}%)
                </span>
              )}
            </p>
            <p>
              <span className="text-slate-400">Top province by value:</span>{' '}
              <span className="text-slate-100">
                {insights.topProvince ? insights.topProvince.label : 'N/A'}
              </span>
              {insights.topProvince && (
                <span className="text-slate-400 ml-2">
                  ({Number(insights.topProvince.loans || 0).toLocaleString()} loans, {insights.topProvinceShare.toFixed(1)}%)
                </span>
              )}
            </p>
            <p>
              <span className="text-slate-400">Collected vs total fees:</span>{' '}
              <span className="text-slate-100">{insights.earnedShare.toFixed(1)}%</span>
            </p>
            <p>
              <span className="text-slate-400">Repeat borrowers:</span>{' '}
              <span className="text-slate-100">{(statistics?.repeat_borrowers ?? 0).toLocaleString()}</span>
            </p>
            <p>
              <span className="text-slate-400">Performance prediction (ML):</span>{' '}
              <span className="text-slate-100">
                {trendForecast
                  ? `${formatNumber(trendForecast.nextValue, 0)} disbursed, ${formatNumber(trendForecast.nextVolume, 0)} loans`
                  : 'N/A'}
              </span>
            </p>
            <p>
              <span className="text-slate-400">Forecast confidence (ML R²):</span>{' '}
              <span className="text-slate-100">
                {trendForecast
                  ? `${(trendForecast.valueR2 * 100).toFixed(1)}% value, ${(trendForecast.volumeR2 * 100).toFixed(1)}% volume`
                  : 'N/A'}
              </span>
            </p>
            <p>
              <span className="text-slate-400">Prescriptive analytics (ML):</span>{' '}
              <span className="text-slate-100">
                {insights.topProvince || insights.topType
                  ? `Prioritize ${insights.topProvince?.label ?? 'top province'} & ${insights.topType?.label ?? 'top loan type'} for next-period offers.`
                  : 'N/A'}
              </span>
            </p>
            </div>
          </Card>

          <Card className="p-3">
            <h3 className="text-xs font-semibold text-slate-500 mb-2">Payment Scenario</h3>
            {feeSummaryLoading ? (
              <div className="h-40 flex items-center justify-center text-slate-400">Loading table...</div>
            ) : feeSummaryError ? (
              <div className="h-40 flex items-center justify-center text-red-400">{feeSummaryError}</div>
            ) : !(feeSummary?.test_table || []).length ? (
              <div className="h-40 flex items-center justify-center text-slate-400">No payment scenarios</div>
            ) : (
            <div className="rounded-lg border border-slate-200/10 w-full overflow-hidden">
                <table className="w-full table-fixed text-[10px] md:text-[11px]">
                  <colgroup>
                    <col className="w-[22%]" />
                    <col className="w-[15%]" />
                    <col className="w-[12%]" />
                    <col className="w-[23%]" />
                    <col className="w-[12%]" />
                    <col className="w-[16%]" />
                  </colgroup>
                  <thead className="sticky top-0 bg-slate-900/70 backdrop-blur border-b border-slate-200/10">
                    <tr className="text-left text-slate-400">
                      <th className="py-2 px-2 font-semibold whitespace-nowrap overflow-hidden text-ellipsis">Scenario</th>
                      <th className="py-2 px-2 font-semibold text-right whitespace-nowrap overflow-hidden text-ellipsis">Customers</th>
                      <th className="py-2 px-2 font-semibold text-right whitespace-nowrap overflow-hidden text-ellipsis">Loans</th>
                      <th className="py-2 px-2 font-semibold text-right whitespace-nowrap overflow-hidden text-ellipsis">Tot Repay</th>
                      <th className="py-2 px-2 font-semibold text-right whitespace-nowrap overflow-hidden text-ellipsis">Repay %</th>
                      <th className="py-2 px-2 font-semibold text-right whitespace-nowrap overflow-hidden text-ellipsis">Coll Fees</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(feeSummary?.test_table || []).map((row, idx) => {
                      const isTotal = String(row.label).toLowerCase() === 'total';
                      return (
                        <tr
                          key={`${row.label}-${idx}`}
                          className={`border-b border-slate-200/5 ${
                            isTotal ? 'font-semibold text-slate-100 bg-slate-800/50 border-t border-slate-200/10' : 'text-slate-200/90'
                          }`}
                        >
                          <td className="py-2 px-2 truncate" title={String(row.label)}>{row.label}</td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">{Number(row.customers || 0).toLocaleString()}</td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">{Number((row as any).loans || 0).toLocaleString()}</td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">{formatNumber(Number((row as any).repayment || 0), 0)}</td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">{Number((row as any).repayment_percentage || 0).toFixed(1)}%</td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">{formatNumber(Number((row as any).earned || 0), 0)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-3">
          <h3 className="text-xs font-semibold text-slate-500 mb-2">Trend Highlights</h3>
          <div className="space-y-1.5 text-[11px] text-slate-300">
            <p>
              <span className="text-slate-400">Peak disbursement day:</span>{' '}
              <span className="text-slate-100">{insights.peakDay?.name || 'N/A'}</span>
            </p>
            <p>
              <span className="text-slate-400">Peak disbursement value:</span>{' '}
              <span className="text-slate-100">{formatNumber(Number(insights.peakDay?.Value || 0), 0)}</span>
            </p>
            <p>
              <span className="text-slate-400">Active vs eligible:</span>{' '}
              <span className="text-slate-100">{stats.activeEligiblePercent.toFixed(1)}%</span>
            </p>
            <p>
              <span className="text-slate-400">Active share of Total bk loan customers:</span>{' '}
              <span className="text-slate-100">
                {stats.totalCustomers > 0
                  ? ((stats.activeCustomers / stats.totalCustomers) * 100).toFixed(1)
                  : '0.0'}
                %
              </span>
            </p>
              </div>
          </Card>

      </section>
      
    </div>
  );
};
