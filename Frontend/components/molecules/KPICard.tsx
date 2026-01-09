import React from 'react';
import { Card } from '../atoms/Card';
import { TrendingUp, TrendingDown, Loader2 } from 'lucide-react';

interface KPICardProps {
  title: string;
  value: string | number;
  subtext: string;
  icon: React.ElementType;
  trend?: 'up' | 'down';
  trendValue?: string;
  isLoading?: boolean;
}

export const KPICard: React.FC<KPICardProps> = ({ title, value, subtext, icon: Icon, trend, trendValue, isLoading = false }) => {
  if (isLoading) {
    return (
      <Card className="p-6 transition-all">
        <div className="flex justify-between items-start">
          <div className="flex-1">
            <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-24 mb-3 animate-pulse"></div>
            <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded w-20 mb-2 animate-pulse"></div>
          </div>
          <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-700">
            <Loader2 className="animate-spin text-slate-400" size={24} />
          </div>
        </div>
        <div className="mt-4">
          <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-32 animate-pulse"></div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-6 transition-all hover:shadow-md hover:-translate-y-1">
      <div className="flex justify-between items-start">
        <div>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{value}</h3>
        </div>
        <div className={`p-3 rounded-lg ${trend === 'up' ? 'bg-blue-50 dark:bg-blue-900/30 text-bk-blue dark:text-blue-400' : 'bg-yellow-50 dark:bg-yellow-900/30 text-bk-yellow dark:text-yellow-400'}`}>
          <Icon size={24} />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between">
        {trendValue && (
          <span className={`text-sm font-medium flex items-center ${trend === 'up' ? 'text-green-500' : 'text-red-500'}`}>
            {trend === 'up' ? <TrendingUp size={16} className="mr-1" /> : <TrendingDown size={16} className="mr-1" />}
            {trendValue}
          </span>
        )}
        <span className="text-xs text-slate-400">{subtext}</span>
      </div>
    </Card>
  );
};