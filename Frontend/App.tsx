import React, { useState, useEffect } from 'react';
import { LoginForm } from './components/organisms/LoginForm';
import { DashboardLayout } from './components/templates/DashboardLayout';
import { FilterableCharts } from './components/organisms/FilterableCharts';
import { FilterableCustomerTable, FilterableLoanTable } from './components/organisms/FilterableTable';
import AdminPanel from './components/organisms/AdminPanel';
import { useAuth } from './contexts/AuthContext';
import { PieChart, Loader2 } from 'lucide-react';

const App: React.FC = () => {
  const { user, isLoggedIn, isLoading: authLoading, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [darkMode, setDarkMode] = useState(true);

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
    >
      <>
        {activeTab === 'overview' && <FilterableCharts />}
        {activeTab === 'customers' && <FilterableCustomerTable />}
        {activeTab === 'loans' && <FilterableLoanTable />}
        {activeTab === 'analytics' && (
          <div className="flex flex-col items-center justify-center h-96 text-slate-400 bg-white dark:bg-slate-800 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
            <PieChart size={64} className="mb-4 opacity-50" />
            <h3 className="text-xl font-bold mb-2">Advanced Analytics</h3>
            <p>Predictive models and cohort analysis module coming soon.</p>
          </div>
        )}
        {activeTab === 'admin' && user?.role?.toLowerCase() === 'admin' && (
          <AdminPanel currentUserRole={user.role} />
        )}
      </>
    </DashboardLayout>
  );
};

export default App;
