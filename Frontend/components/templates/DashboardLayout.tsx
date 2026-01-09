import React, { ReactNode } from 'react';
import { Sidebar } from '../organisms/Sidebar';
import { Header } from '../organisms/Header';

interface User {
  id: number;
  username: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  role: string;
  department: string | null;
  status: string;
}

interface DashboardLayoutProps {
  children: ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  darkMode: boolean;
  setDarkMode: (mode: boolean) => void;
  onLogout: () => void;
  user: User | null;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ 
  children, activeTab, setActiveTab, darkMode, setDarkMode, onLogout, user 
}) => {
  return (
    <div className={`min-h-screen bg-bk-light dark:bg-slate-900 transition-colors duration-300 font-sans`}>
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} onLogout={onLogout} userRole={user?.role} />
      
      <div className="md:ml-64 transition-all duration-300 flex flex-col min-h-screen">
        <Header 
          darkMode={darkMode} 
          toggleDarkMode={() => setDarkMode(!darkMode)} 
          activeTab={activeTab}
          user={user}
        />
        <main className="p-6 flex-1">
          {children}
        </main>
        
        <footer className="p-6 text-center text-xs text-slate-400 border-t border-slate-200 dark:border-slate-800">
          &copy; {new Date().getFullYear()} Bank of Kigali. All rights reserved. DFS Project.
        </footer>
      </div>
    </div>
  );
};