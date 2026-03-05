import React from 'react';
import { Home, UserCircle2, Settings, LogOut, Shield, X, ChevronLeft, ChevronRight } from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onLogout: () => void;
  userRole?: string;
  isOpen: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, onLogout, userRole, isOpen, onClose, collapsed, onToggleCollapsed }) => {
  const menuItems = [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'customer360', label: 'Customer 360', icon: UserCircle2 },
  ];

  // Add admin tab if user is admin
  const isAdmin = userRole?.toLowerCase() === 'admin';
  if (isAdmin) {
    menuItems.push({ id: 'admin', label: 'Admin', icon: Shield });
  }

  return (
    <div
      className={`fixed left-0 top-0 z-30 flex flex-col ${collapsed ? 'w-16' : 'w-52'} bg-bk-navy text-white h-screen shadow-xl ${
        isOpen ? 'flex' : 'hidden'
      } md:flex`}
    >
      <div className={`flex items-center justify-between border-b border-white/10 ${collapsed ? 'p-3' : 'p-4'}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center justify-center">
            <img src="/bk_logo.png" alt="DFS Logo" className="w-6 h-6 object-contain" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight">DFS</h1>
              <p className="text-[10px] text-slate-300 uppercase tracking-wider">Dashboard</p>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          {/* Mobile close */}
          <button
            type="button"
            onClick={onClose}
            className="md:hidden p-1 rounded hover:bg-white/10 text-slate-200"
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
          {/* Desktop collapse toggle */}
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="hidden md:inline-flex p-1 rounded hover:bg-white/10 text-slate-200"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand' : 'Collapse'}
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>
      </div>

      <nav className={`flex-1 overflow-y-auto ${collapsed ? 'p-2 space-y-2' : 'p-3 space-y-2'}`}>
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
              }}
              title={item.label}
              className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'space-x-3 px-3'} py-2.5 rounded-lg transition-all duration-200 ${
                isActive
                  ? 'bg-bk-blue text-white shadow-lg translate-x-1'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon
                size={18}
                className={isActive ? 'text-bk-yellow' : 'text-slate-300'}
              />
              {!collapsed && <span className="text-sm font-medium">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10">
        <button
          title="Settings"
          className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'space-x-3 px-3'} py-2.5 text-slate-300 hover:bg-white/5 rounded-lg transition-colors`}
        >
          <Settings size={18} />
          {!collapsed && <span className="text-sm">Settings</span>}
        </button>
        <button 
          onClick={onLogout}
          title="Logout"
          className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'space-x-3 px-3'} py-2.5 text-red-300 hover:bg-red-500/20 hover:text-red-200 rounded-lg transition-colors mt-2`}
        >
          <LogOut size={18} />
          {!collapsed && <span className="text-sm">Logout</span>}
        </button>
      </div>
    </div>
  );
};