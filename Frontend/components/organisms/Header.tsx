import React from 'react';
import { Moon, Sun, Bell, User, Menu } from 'lucide-react';
import { Button } from '../atoms/Button';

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

interface HeaderProps {
  darkMode: boolean;
  toggleDarkMode: () => void;
  activeTab: string;
  user: User | null;
  onToggleSidebar: () => void;
  filterComponent?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({ darkMode, toggleDarkMode, activeTab, user, onToggleSidebar, filterComponent }) => {
  // Generate user initials
  const getInitials = (): string => {
    if (!user) return 'U';
    const firstName = user.first_name || '';
    const lastName = user.last_name || '';
    if (firstName && lastName) {
      return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
    } else if (firstName) {
      return firstName.substring(0, 2).toUpperCase();
    } else if (lastName) {
      return lastName.substring(0, 2).toUpperCase();
    } else if (user.username) {
      return user.username.substring(0, 2).toUpperCase();
    }
    return 'U';
  };

  // Get display name
  const getDisplayName = (): string => {
    if (!user) return 'User';
    if (user.first_name && user.last_name) {
      return `${user.first_name} ${user.last_name}`;
    } else if (user.first_name) {
      return user.first_name;
    } else if (user.last_name) {
      return user.last_name;
    }
    return user.username;
  };

  // Get role display name
  const getRoleDisplay = (): string => {
    if (!user) return 'User';
    const role = user.role?.toLowerCase() || '';
    const roleMap: { [key: string]: string } = {
      'admin': 'Administrator',
      'manager': 'Manager',
      'general': 'General User'
    };
    return roleMap[role] || user.role || 'User';
  };
  return (
    <header className="sticky top-0 z-10 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 px-6 py-4 flex items-center justify-between shadow-sm">
      <div className="flex items-center text-slate-500 dark:text-slate-400 text-sm">
         <button
           type="button"
           onClick={onToggleSidebar}
           className="mr-4 p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
           aria-label="Toggle sidebar"
         >
           <Menu />
         </button>
         <span className="font-semibold text-slate-900 dark:text-white">DFS</span>
         <img
           src="/brand-logov.png"
           alt="DFS Logo"
           className="hidden md:block h-10 w-auto object-contain ml-3"
         />
      </div>

      <div className="flex items-center space-x-3">
        {/* Filter placed before actions */}
        {filterComponent && (
          <div className="hidden md:block">
            {filterComponent}
          </div>
        )}

        <button 
          onClick={toggleDarkMode}
          className="p-2 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {darkMode ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        
        <button className="p-2 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative">
          <Bell size={20} />
          <span className="absolute top-1 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-white dark:border-slate-900"></span>
        </button>

        <div className="flex items-center space-x-3 pl-4 border-l border-slate-200 dark:border-slate-700">
          <div className="w-9 h-9 rounded-lg bg-bk-blue flex items-center justify-center text-white text-xs font-bold shadow-md">
            {getInitials()}
          </div>
          <div className="hidden lg:block">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{getDisplayName()}</p>
            <p className="text-xs text-slate-500">{getRoleDisplay()}</p>
          </div>
        </div>
      </div>
    </header>
  );
};