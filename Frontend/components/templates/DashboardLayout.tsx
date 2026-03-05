import React, { ReactNode, useState } from 'react';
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
  headerFilterComponent?: ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ 
  children, activeTab, setActiveTab, darkMode, setDarkMode, onLogout, user, headerFilterComponent
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);

  return (
    <div className={`min-h-screen bg-bk-light dark:bg-slate-900 transition-colors duration-300 font-sans`}>
      {/* Backdrop (mobile) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-20 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLogout={onLogout}
        userRole={user?.role}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
      />
      
      <div className={`${sidebarCollapsed ? 'md:ml-16' : 'md:ml-52'} transition-all duration-300 flex flex-col min-h-screen`}>
        <Header 
          darkMode={darkMode} 
          toggleDarkMode={() => setDarkMode(!darkMode)} 
          activeTab={activeTab}
          user={user}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          filterComponent={headerFilterComponent}
        />
        <main className="p-4 flex-1">
          {children}
        </main>
        
        <footer className="p-4 text-center text-[10px] text-slate-400 border-t border-slate-200 dark:border-slate-800">
          &copy; {new Date().getFullYear()} DFS. All rights reserved.
        </footer>
      </div>
    </div>
  );
};