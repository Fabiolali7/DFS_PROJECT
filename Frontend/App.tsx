import React, { useState, useEffect } from 'react';
import { LoginForm } from './components/organisms/LoginForm';
import { DashboardLayout } from './components/templates/DashboardLayout';
import { FilterableCharts } from './components/organisms/FilterableCharts';
import { Customer360Page } from './components/organisms/Customer360Page';
import AdminPanel from './components/organisms/AdminPanel';
import { useAuth } from './contexts/AuthContext';
import { useCustomers } from './hooks';
import { Loader2 } from 'lucide-react';

const App: React.FC = () => {
  const { user, isLoggedIn, isLoading: authLoading, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [darkMode, setDarkMode] = useState(true);
  const [overviewDateRange, setOverviewDateRange] = useState<'week' | '2week' | 'month' | 'year' | ''>('');

  // Prefetch customer data to reduce wait when switching tabs
  useCustomers({ skip: 0, limit: 5000, enabled: isLoggedIn });

  // Theme Effect
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // Show loading state while checking authentication
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bk-light dark:bg-slate-900">
        <div className="flex flex-col items-center text-bk-blue">
          <Loader2 className="animate-spin mb-4" size={48} />
          <p className="font-medium">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return <LoginForm onLogin={() => {}} />;
  }

  return (
    <DashboardLayout 
      activeTab={activeTab} 
      setActiveTab={setActiveTab} 
      darkMode={darkMode} 
      setDarkMode={setDarkMode}
      onLogout={logout}
      user={user}
      headerFilterComponent={
        activeTab === 'overview' ? (
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400">Date range</label>
            <select
              className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 text-xs rounded px-2 py-1"
              value={overviewDateRange}
              onChange={(e) => setOverviewDateRange(e.target.value as any)}
            >
              <option value="">All</option>
              <option value="week">Last 7 days</option>
              <option value="2week">Last 14 days</option>
              <option value="month">Last 1 month</option>
              <option value="year">Last 1 year</option>
            </select>
          </div>
        ) : undefined
      }
    >
      <>
        {activeTab === 'overview' && (
          <FilterableCharts dateRange={overviewDateRange} />
        )}
        {activeTab === 'customer360' && <Customer360Page />}
        {activeTab === 'admin' && user?.role?.toLowerCase() === 'admin' && (
          <AdminPanel currentUserRole={user.role} />
        )}
      </>
    </DashboardLayout>
  );
};

export default App;
