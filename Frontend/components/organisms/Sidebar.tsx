import React from 'react';
import { LayoutDashboard, Users, CreditCard, PieChart, Settings, LogOut, Wallet, Shield } from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onLogout: () => void;
  userRole?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, onLogout, userRole }) => {
  const menuItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'loans', label: 'Loans Portfolio', icon: CreditCard },
    { id: 'analytics', label: 'Advanced Analytics', icon: PieChart },
  ];

  // Add admin tab if user is admin
  const isAdmin = userRole?.toLowerCase() === 'admin';
  if (isAdmin) {
    menuItems.push({ id: 'admin', label: 'User Management', icon: Shield });
  }

  return (
    <div className="hidden md:flex flex-col w-64 bg-bk-navy text-white h-screen fixed left-0 top-0 z-20 shadow-xl">
      <div className="p-6 flex items-center space-x-3 border-b border-white/10">
        <div className="bg-bk-yellow p-2 rounded-lg shadow-md">
          <Wallet className="text-bk-navy w-6 h-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight">BK DFS</h1>
          <p className="text-[10px] text-slate-300 uppercase tracking-wider">Dashboard</p>
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all duration-200 ${
                isActive
                  ? 'bg-bk-blue text-white shadow-lg translate-x-1'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon size={20} />
              <span className="font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10">
        <button className="w-full flex items-center space-x-3 px-4 py-3 text-slate-300 hover:bg-white/5 rounded-lg transition-colors">
          <Settings size={20} />
          <span>Settings</span>
        </button>
        <button 
          onClick={onLogout}
          className="w-full flex items-center space-x-3 px-4 py-3 text-red-300 hover:bg-red-500/20 hover:text-red-200 rounded-lg transition-colors mt-2"
        >
          <LogOut size={20} />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );
};