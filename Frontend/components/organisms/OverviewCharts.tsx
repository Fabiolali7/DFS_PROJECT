import React, { useMemo } from 'react';
import { Customer, Loan, LoanStatus, Gender, ProductType } from '../../types';
import { KPICard } from '../molecules/KPICard';
import { Card } from '../atoms/Card';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell, AreaChart, Area, ComposedChart, Line
} from 'recharts';
import { Users, DollarSign, Activity, AlertCircle, CheckCircle, PieChart as PieChartIcon, RefreshCw, Layers, TrendingUp, TrendingDown, Loader2 } from 'lucide-react';

interface OverviewChartsProps {
  customers: Customer[];
  loans: Loan[];
  customersLoading?: boolean;
  loansLoading?: boolean;
}

// Brand Colors
const COLORS = {
  primary: '#034EA2',   // BK Blue
  secondary: '#EB9C20', // BK Yellow
  success: '#10B981',
  danger: '#EF4444',
  text: '#64748B'
};

const PIE_COLORS = ['#034EA2', '#EB9C20', '#10B981', '#6366f1'];
const RISK_COLORS = ['#10B981', '#F59E0B', '#EF4444']; // Green, Orange, Red

// Chart Loading Skeleton Component
const ChartSkeleton: React.FC<{ height?: string }> = ({ height = "h-60" }) => (
  <div className={`${height} flex items-center justify-center`}>
    <div className="text-center">
      <Loader2 className="animate-spin mx-auto mb-2 text-slate-400" size={32} />
      <p className="text-sm text-slate-500">Loading chart...</p>
    </div>
  </div>
);

export const OverviewCharts: React.FC<OverviewChartsProps> = ({ customers, loans, customersLoading = false, loansLoading = false }) => {
  
  // --- CALCULATIONS ---
  // Based on models.py table definitions:
  // 1. customers_view (Customer): "all customers who opt in to the microloans product"
  //    - ALL records in this view are opted-in customers
  // 2. instruments (Instrument): "all loans created in LMS"
  //    - Contains all loan records with customer_id linking to customers_view
  // 3. receipts (Receipt): "all receipts created against a loan in LMS"
  //    - Used by backend to calculate fees (sum of facilitation + daily + penalty + rollover fees)
  
  const stats = useMemo(() => {
    // ===== CUSTOMER METRICS (from customers_view) =====
    
    // Total Customers: Count all customers (both opted in and opted out)
    const totalCustomers = customers.length;
    
    // Customer Opt-In: Count customers with status === 1 (Opted In)
    const optedInCustomerIds = new Set(
      customers
        .filter(c => c.status === 1 && c.customer_id !== null && c.customer_id !== undefined)
        .map(c => c.customer_id!)
    );
    const optedIn = optedInCustomerIds.size;
    
    // Customer Opt-Out: Count customers with status !== 1 (Opted Out)
    const optedOut = totalCustomers - optedIn;
    
    // Eligible Customers: Count distinct customer_id where is_eligible is true
    // Eligibility criteria (calculated in backend): credit_limit > 0 AND current_credit_limit > 0 AND current_credit_limit <= credit_limit
    const eligibleCustomerIds = new Set(
      customers
        .filter(c => c.is_eligible && c.customer_id !== null && c.customer_id !== undefined)
        .map(c => c.customer_id!)
    );
    const eligible = eligibleCustomerIds.size;
    
    // Active Customers: Customers with is_active = true (customers with open instruments)
    // Uses the is_active column from customers table
    const activeCustomers = customers.filter(c => c.is_active).length;
    
    // ===== LOAN METRICS (from instruments table) =====
    
    // Total Loan Count: Count of all loans created in LMS
    const totalLoanCount = loans.length;
    
    // Total Disbursed: Sum of all loan amounts from instruments table
    const totalDisbursed = loans.reduce((acc, l) => acc + l.amount, 0);
    
    // Revenue: Sum of fees calculated from receipts table
    // Backend calculates fees per loan from receipts:
    //   facilitation_fee_paid + daily_fee_paid + penalty_fee_paid + rollover_fee_paid
    // This is included in each loan's fees field
    const totalRevenue = loans.reduce((acc, l) => acc + l.fees, 0);
    
    // ===== CALCULATED METRICS =====
    
    // Average Ticket Size: Average loan amount
    const avgTicketSize = totalLoanCount > 0 ? totalDisbursed / totalLoanCount : 0;
    
    // Utilization Rate: Percentage of eligible customers who are active (have taken loans)
    const utilizationRate = eligible > 0 ? (activeCustomers / eligible) * 100 : 0;
    
    // ===== RISK & STATUS METRICS (from instruments table) =====
    
    // Active Loans: Loans with status "Open" (outstanding loans)
    const activeLoans = loans.filter(l => l.status === LoanStatus.Open).length;
    
    // Defaulted Loans: Loans with status "Defaulted"
    const defaultedLoans = loans.filter(l => l.status === LoanStatus.Defaulted).length;
    
    // Rolled Over Loans: Loans where is_rolled_over is true (determined from receipts.rollover_fee_paid > 0)
    const rolledOverLoans = loans.filter(l => l.is_rolled_over).length;
    
    // Fully Repaid Loans: Loans with status "Closed" (completed/paid off)
    const fullyRepaidLoans = loans.filter(l => l.status === LoanStatus.Closed).length;

    // Default Rate: Percentage of loans that are defaulted
    const defaultRate = totalLoanCount > 0 ? (defaultedLoans / totalLoanCount) * 100 : 0;
    
    // Roll Over Rate: Percentage of loans that have been rolled over
    const rollOverRate = totalLoanCount > 0 ? (rolledOverLoans / totalLoanCount) * 100 : 0;
    
    // Repayment Rate: Percentage of loans that are fully repaid (closed)
    const repaymentRate = totalLoanCount > 0 ? (fullyRepaidLoans / totalLoanCount) * 100 : 0;

    return {
      totalCustomers,
      optedIn,
      optedOut,
      eligible,
      activeCustomers,
      utilizationRate: utilizationRate.toFixed(1),
      totalLoanCount,
      totalDisbursed,
      totalRevenue,
      avgTicketSize,
      activeLoans,
      defaultRate: defaultRate.toFixed(1),
      rollOverRate: rollOverRate.toFixed(1),
      repaymentRate: repaymentRate.toFixed(1),
    };
  }, [customers, loans]);

  // Chart: Customer Funnel (OptIn -> Eligible -> Active)
  const funnelData = useMemo(() => [
    { name: 'Opted In', value: stats.optedIn },
    { name: 'Eligible', value: stats.eligible },
    { name: 'Active', value: stats.activeCustomers },
  ], [stats]);

  // Chart: Loan Product Mix
  const productMixData = useMemo(() => {
    const counts = loans.reduce((acc, loan) => {
      acc[loan.type] = (acc[loan.type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    return Object.keys(counts).map(key => ({ name: key, value: counts[key] }));
  }, [loans]);

  // Chart: Risk by Product Type (Default Rate per Product)
  const riskByProductData = useMemo(() => {
    const grouped = loans.reduce((acc, loan) => {
      if (!acc[loan.type]) acc[loan.type] = { total: 0, defaulted: 0 };
      acc[loan.type].total++;
      if (loan.status === LoanStatus.Defaulted) acc[loan.type].defaulted++;
      return acc;
    }, {} as Record<string, {total: number, defaulted: number}>);

    return Object.keys(grouped).map(type => ({
      name: type,
      rate: ((grouped[type].defaulted / grouped[type].total) * 100).toFixed(1)
    }));
  }, [loans]);

  // Chart: Demographics (Gender Split of Active Customers)
  // Active customers are those with is_active = true (customers with open instruments)
  // Gender data comes from customers_view table
  const genderData = useMemo(() => {
    // Filter customers by is_active column from customers table
    const activeCustomers = customers.filter(c => c.is_active);
    
    const male = activeCustomers.filter(c => c.gender === Gender.Male).length;
    const female = activeCustomers.filter(c => c.gender === Gender.Female).length;
    
    return [
      { name: 'Male', value: male },
      { name: 'Female', value: female }
    ];
  }, [customers]);

  // Chart: Revenue Share (Simulated)
  // Actual Revenue share vs total portfolio revenues (MTN and YABX share to BK)
  // Assumption: BK 60%, MTN 25%, YABX 15%
  const revenueShareData = useMemo(() => [
    { name: 'BK Share', value: stats.totalRevenue * 0.60 },
    { name: 'MTN Share', value: stats.totalRevenue * 0.25 },
    { name: 'YABX Share', value: stats.totalRevenue * 0.15 },
  ], [stats.totalRevenue]);

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      
      {/* SECTION 1: CUSTOMER METRICS */}
      <section>
        <div className="flex items-center space-x-2 mb-4">
          <Users className="text-bk-blue" />
          <h2 className="text-xl font-bold text-slate-800 dark:text-white">Customer Metrics</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
          {/* Total Customers Card with Opt In and Opt Out KPIs */}
          {customersLoading ? (
            <KPICard title="Total Customers" value="0" subtext="Loading..." icon={Users} isLoading={true} />
          ) : (
            <Card className="p-6 transition-all hover:shadow-md hover:-translate-y-1">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Total Customers</p>
                  <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{stats.totalCustomers.toLocaleString()}</h3>
                </div>
                <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-bk-blue dark:text-blue-400">
                  <Users size={24} />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <span className="text-xs text-slate-400 flex items-center">
                    Opt In: <span className="text-sm font-medium text-green-500 ml-1 flex items-center">
                      <TrendingUp size={16} className="mr-1" />
                      {stats.optedIn.toLocaleString()}
                    </span>
                  </span>
                  <span className="text-xs text-slate-400 flex items-center">
                    Opt Out: <span className="text-sm font-medium text-red-500 ml-1 flex items-center">
                      <TrendingDown size={16} className="mr-1" />
                      {stats.optedOut.toLocaleString()}
                    </span>
                  </span>
                </div>
              </div>
            </Card>
          )}
          <KPICard title="Eligible Customers" value={stats.eligible.toLocaleString()} subtext="Met Criteria" icon={CheckCircle} trend="up" isLoading={customersLoading} />
          <KPICard title="Active Customers" value={stats.activeCustomers.toLocaleString()} subtext="With open instruments" icon={Activity} trend="up" trendValue="+5%" isLoading={customersLoading} />
          <KPICard title="Utilization Rate" value={`${stats.utilizationRate}%`} subtext="Active / Eligible" icon={Layers} trend="down" trendValue="-1.2%" isLoading={customersLoading || loansLoading} />
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="p-6">
            <h3 className="text-sm font-semibold text-slate-500 mb-4">Customer Funnel</h3>
            {customersLoading ? (
              <ChartSkeleton />
            ) : (
              <div className="h-60">
                <ResponsiveContainer>
                  <BarChart data={funnelData} layout="vertical">
                     <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.3} />
                     <XAxis type="number" hide />
                     <YAxis dataKey="name" type="category" width={80} stroke={COLORS.text} />
                     <Tooltip cursor={{fill: 'transparent'}} contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#fff' }} />
                     <Bar dataKey="value" fill={COLORS.primary} radius={[0, 4, 4, 0]} barSize={30}>
                       {funnelData.map((e, i) => <Cell key={i} fill={[COLORS.primary, COLORS.secondary, '#10B981'][i]} />)}
                     </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
          <Card className="p-6 lg:col-span-2">
            <h3 className="text-sm font-semibold text-slate-500 mb-4">Active Customers by Gender & Age (Proxy)</h3>
            {customersLoading ? (
              <ChartSkeleton />
            ) : (
              <div className="h-60">
                <ResponsiveContainer>
                   <PieChart>
                      <Pie data={genderData} cx="50%" cy="50%" innerRadius={0} outerRadius={80} dataKey="value" label={({name, percent}) => `${name} ${(percent * 100).toFixed(0)}%`}>
                        <Cell fill={COLORS.primary} />
                        <Cell fill="#ec4899" />
                      </Pie>
                      <Tooltip />
                      <Legend verticalAlign="middle" align="right" layout="vertical" />
                   </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      </section>

      {/* SECTION 2: LOAN PORTFOLIO */}
      <section>
        <div className="flex items-center space-x-2 mb-4">
          <DollarSign className="text-bk-blue" />
          <h2 className="text-xl font-bold text-slate-800 dark:text-white">Loan Portfolio</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
          <KPICard title="Loan Count" value={stats.totalLoanCount.toLocaleString()} subtext="Total Disbursed" icon={Layers} isLoading={loansLoading} />
          <KPICard title="Disbursement Value" value={`RWF ${(stats.totalDisbursed / 1000000).toFixed(2)}M`} subtext="Total Volume" icon={DollarSign} trend="up" isLoading={loansLoading} />
          <KPICard title="Avg Ticket Size" value={`RWF ${Math.round(stats.avgTicketSize).toLocaleString()}`} subtext="Per Loan" icon={PieChartIcon} isLoading={loansLoading} />
          <KPICard title="Revenue Generated" value={`RWF ${(stats.totalRevenue / 1000000).toFixed(2)}M`} subtext="Total Fees" icon={DollarSign} trend="up" isLoading={loansLoading} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
           <Card className="p-6">
             <h3 className="text-sm font-semibold text-slate-500 mb-4">Product Mix (Count)</h3>
             {loansLoading ? (
               <ChartSkeleton height="h-64" />
             ) : (
               <div className="h-64">
                 <ResponsiveContainer>
                   <PieChart>
                     <Pie data={productMixData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                       {productMixData.map((entry, index) => <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />)}
                     </Pie>
                     <Tooltip />
                     <Legend verticalAlign="bottom" />
                   </PieChart>
                 </ResponsiveContainer>
               </div>
             )}
           </Card>
           <Card className="p-6">
             <h3 className="text-sm font-semibold text-slate-500 mb-4">Revenue Share Distribution</h3>
             {loansLoading ? (
               <ChartSkeleton height="h-64" />
             ) : (
               <div className="h-64">
                 <ResponsiveContainer>
                   <PieChart>
                     <Pie data={revenueShareData} cx="50%" cy="50%" outerRadius={80} dataKey="value">
                       <Cell fill={COLORS.primary} />
                       <Cell fill="#FDB913" />
                       <Cell fill="#10B981" />
                     </Pie>
                     <Tooltip formatter={(value: number) => `RWF ${(value/1000).toFixed(0)}k`} />
                     <Legend verticalAlign="bottom" />
                   </PieChart>
                 </ResponsiveContainer>
               </div>
             )}
           </Card>
        </div>
      </section>

      {/* SECTION 3: RISK & QUALITY */}
      <section>
        <div className="flex items-center space-x-2 mb-4">
          <AlertCircle className="text-red-500" />
          <h2 className="text-xl font-bold text-slate-800 dark:text-white">Risk & Quality</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
          <KPICard title="Active Loans" value={stats.activeLoans} subtext="Outstanding" icon={Activity} isLoading={loansLoading} />
          <KPICard title="Repayment Rate" value={`${stats.repaymentRate}%`} subtext="Paid on time" icon={CheckCircle} trend="up" trendValue="+1.5%" isLoading={loansLoading} />
          <KPICard title="Roll Over Rate" value={`${stats.rollOverRate}%`} subtext="Extended Loans" icon={RefreshCw} trend="down" isLoading={loansLoading} />
          <KPICard title="Default Rate" value={`${stats.defaultRate}%`} subtext="Portfolio at Risk" icon={AlertCircle} trend="down" trendValue="-0.5%" isLoading={loansLoading} />
        </div>

        <div className="grid grid-cols-1 gap-6">
          <Card className="p-6">
            <h3 className="text-sm font-semibold text-slate-500 mb-4">Default Rate by Product Type</h3>
            {loansLoading ? (
              <ChartSkeleton height="h-64" />
            ) : (
              <div className="h-64">
                <ResponsiveContainer>
                <BarChart data={riskByProductData}>
                   <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                   <XAxis dataKey="name" stroke={COLORS.text} />
                   <YAxis unit="%" stroke={COLORS.text} />
                   <Tooltip cursor={{fill: 'transparent'}} contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#fff' }} />
                   <Bar dataKey="rate" fill={COLORS.danger} barSize={60} radius={[4, 4, 0, 0]}>
                     {riskByProductData.map((entry, index) => (
                       <Cell key={`cell-${index}`} fill={Number(entry.rate) > 5 ? COLORS.danger : COLORS.secondary} />
                     ))}
                   </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            )}
          </Card>
        </div>
      </section>

    </div>
  );
};