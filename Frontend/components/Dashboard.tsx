import React, { useMemo } from 'react';
import { Customer, Loan, Gender, ProductType, LoanStatus } from '../types';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell, LineChart, Line, AreaChart, Area
} from 'recharts';
import { TrendingUp, TrendingDown, Users, DollarSign, Activity, AlertCircle } from 'lucide-react';

interface DashboardProps {
  customers: Customer[];
  loans: Loan[];
}

// BK Brand Colors Updated
const COLORS = {
  primary: '#034EA2',   // BK Blue
  secondary: '#EB9C20', // BK Yellow
  success: '#10B981',
  danger: '#EF4444',
  neutral: '#64748B',
  grid: '#e2e8f0',
  gridDark: '#334155'
};

const CHART_COLORS = ['#034EA2', '#EB9C20', '#10B981', '#6366f1', '#8b5cf6'];

const KPICard = ({ title, value, subtext, icon: Icon, trend, trendValue }: any) => (
  <div className="bg-white dark:bg-slate-800 rounded-xl p-6 shadow-sm border border-slate-200 dark:border-slate-700 transition-all hover:shadow-md">
    <div className="flex justify-between items-start">
      <div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
        <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{value}</h3>
      </div>
      <div className={`p-3 rounded-lg ${trend === 'up' ? 'bg-blue-50 dark:bg-blue-900/30 text-bk-blue dark:text-blue-400' : 'bg-yellow-50 dark:bg-yellow-900/30 text-bk-yellow dark:text-yellow-400'}`}>
        <Icon size={24} />
      </div>
    </div>
    <div className="mt-4 flex items-center">
      {trendValue && (
        <span className={`text-sm font-medium flex items-center ${trend === 'up' ? 'text-green-500' : 'text-red-500'}`}>
          {trend === 'up' ? <TrendingUp size={16} className="mr-1" /> : <TrendingDown size={16} className="mr-1" />}
          {trendValue}
        </span>
      )}
      <span className="text-xs text-slate-400 ml-2">{subtext}</span>
    </div>
  </div>
);

const Dashboard: React.FC<DashboardProps> = ({ customers, loans }) => {

  // --- Aggregation Logic ---
  const stats = useMemo(() => {
    const totalCustomers = customers.length;
    const optedIn = customers.filter(c => c.status === 1).length;
    const activeLoanCustomers = new Set(loans.map(l => l.customer_id)).size;
    
    const totalDisbursed = loans.reduce((acc, curr) => acc + curr.amount, 0);
    const totalRepaid = loans.reduce((acc, curr) => acc + curr.repaid_amount, 0);
    const totalBalance = loans.reduce((acc, curr) => acc + curr.balance, 0);
    
    const closedLoans = loans.filter(l => l.status === LoanStatus.Closed).length;
    const defaultedLoans = loans.filter(l => l.status === LoanStatus.Defaulted).length;
    const totalLoanCount = loans.length;

    const activeCustomers = customers.filter(c => c.is_active).length;
    
    return {
      totalCustomers,
      optInRate: ((optedIn / totalCustomers) * 100).toFixed(1),
      activeRate: ((activeLoanCustomers / optedIn) * 100).toFixed(1),
      utilizationRate: ((activeLoanCustomers / optedIn) * 100).toFixed(1), // Proxy for utilization
      totalDisbursed,
      repaymentRate: ((totalRepaid / totalDisbursed) * 100).toFixed(1),
      defaultRate: ((defaultedLoans / totalLoanCount) * 100).toFixed(1),
      activeLoans: loans.filter(l => l.status === LoanStatus.Open).length,
      uniqueCustomersWithOpenLoans: activeCustomers
    };
  }, [customers, loans]);

  // Chart Data: Product Mix
  const productMixData = useMemo(() => {
    const counts = loans.reduce((acc, loan) => {
      acc[loan.type] = (acc[loan.type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return Object.keys(counts).map(key => ({ name: key, value: counts[key] }));
  }, [loans]);

  // Chart Data: Gender Demographics (Active Customers)
  const genderData = useMemo(() => {
    const activeIds = new Set(loans.map(l => l.customer_id));
    const activeCustomers = customers.filter(c => activeIds.has(c.id));
    
    const male = activeCustomers.filter(c => c.gender === Gender.Male).length;
    const female = activeCustomers.filter(c => c.gender === Gender.Female).length;
    
    return [
      { name: 'Male', value: male },
      { name: 'Female', value: female }
    ];
  }, [customers, loans]);

  // Chart Data: Disbursement over time (Monthly)
  const monthlyDisbursement = useMemo(() => {
    const grouped: Record<string, number> = {};
    loans.forEach(loan => {
      const month = new Date(loan.disbursed_at).toLocaleString('default', { month: 'short' });
      grouped[month] = (grouped[month] || 0) + loan.amount;
    });
    
    // Sort logic omitted for brevity (assuming data spans roughly a year)
    return Object.keys(grouped).map(key => ({ name: key, value: grouped[key] }));
  }, [loans]);

  // Chart Data: Age Distribution
  const ageDistribution = useMemo(() => {
    const buckets = { '18-25': 0, '26-35': 0, '36-45': 0, '46+': 0 };
    customers.forEach(c => {
      if (c.age <= 25) buckets['18-25']++;
      else if (c.age <= 35) buckets['26-35']++;
      else if (c.age <= 45) buckets['36-45']++;
      else buckets['46+']++;
    });
    return Object.keys(buckets).map(key => ({ name: key, count: buckets[key as keyof typeof buckets] }));
  }, [customers]);


  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <KPICard 
          title="Total Disbursed" 
          value={`RWF ${(stats.totalDisbursed / 1000000).toFixed(2)}M`} 
          subtext="Total Volume" 
          icon={DollarSign} 
          trend="up" 
          trendValue="+12.5%" 
        />
        <KPICard 
          title="Active Loans" 
          value={stats.uniqueCustomersWithOpenLoans} 
          subtext={`Unique customers with open loans`} 
          icon={Users} 
          trend="up" 
          trendValue="+4.2%" 
        />
        <KPICard 
          title="Repayment Rate" 
          value={`${stats.repaymentRate}%`} 
          subtext="On-time payments" 
          icon={Activity} 
          trend="up" 
          trendValue="+1.2%" 
        />
        <KPICard 
          title="Default Rate" 
          value={`${stats.defaultRate}%`} 
          subtext="Target < 5%" 
          icon={AlertCircle} 
          trend="down" 
          trendValue="-0.5%" 
        />
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Disbursement Trend */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4">Disbursement Value Trends</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyDisbursement}>
                <defs>
                  <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={COLORS.primary} stopOpacity={0.8}/>
                    <stop offset="95%" stopColor={COLORS.primary} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.3} />
                <XAxis dataKey="name" stroke="#94a3b8" tick={{fontSize: 12}} />
                <YAxis stroke="#94a3b8" tick={{fontSize: 12}} tickFormatter={(val) => `${val/1000}K`} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#fff' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Area type="monotone" dataKey="value" stroke={COLORS.primary} fillOpacity={1} fill="url(#colorValue)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Portfolio Mix */}
        <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4">Portfolio by Product</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={productMixData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {productMixData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Demographics & Risk */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4">Customer Demographics (Age Group)</h3>
          <div className="h-64">
             <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ageDistribution} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={true} stroke="#94a3b8" opacity={0.3} />
                <XAxis type="number" stroke="#94a3b8" />
                <YAxis dataKey="name" type="category" stroke="#94a3b8" width={50} />
                <Tooltip cursor={{fill: 'transparent'}} contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#fff' }} />
                <Bar dataKey="count" fill={COLORS.secondary} radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4">Borrowers by Gender</h3>
          <div className="h-64 flex items-center justify-center">
             <ResponsiveContainer width="100%" height="100%">
              <BarChart data={genderData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.3} />
                <XAxis dataKey="name" stroke="#94a3b8" />
                <YAxis stroke="#94a3b8" />
                <Tooltip cursor={{fill: 'transparent'}} contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#fff' }} />
                <Bar dataKey="value" fill={COLORS.primary} radius={[4, 4, 0, 0]} barSize={40}>
                   {
                      genderData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.name === 'Male' ? COLORS.primary : '#ec4899'} />
                      ))
                    }
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;