import React from 'react';
import { Card } from '../atoms/Card';
import { TrendingUp, TrendingDown, Loader2 } from 'lucide-react';

interface KPICardProps {
  title: string;
  value: string | number;
  subtext?: string;
  icon: React.ElementType;
  trend?: 'up' | 'down';
  trendValue?: string;
  isLoading?: boolean;
  iconColor?: 'blue' | 'yellow' | 'green' | 'red';
  percentageBadge?: string; // Optional percentage to show in corner
  cornerBadgeText?: string; // Optional text badge (e.g., count) to show in corner
}

export const KPICard: React.FC<KPICardProps> = ({ title, value, subtext, icon: Icon, trend, trendValue, isLoading = false, iconColor = 'yellow', percentageBadge, cornerBadgeText }) => {
  if (isLoading) {
    return (
      <Card className="p-2 transition-all">
        <div className="flex justify-between items-start">
          <div className="flex-1">
            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-20 mb-2 animate-pulse"></div>
            <div className="h-5 bg-slate-200 dark:bg-slate-700 rounded w-16 mb-2 animate-pulse"></div>
          </div>
          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-700 flex-shrink-0 ml-2">
            <Loader2 className="animate-spin text-slate-400" size={18} />
          </div>
        </div>
        <div className="mt-2" />
      </Card>
    );
  }

  return (
    <Card className="p-2 transition-all hover:shadow-md hover:-translate-y-1 relative">
      {/* Percentage badge in bottom-right corner */}
      {percentageBadge && (
        <div className="absolute bottom-1.5 right-1.5 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[9px] font-semibold px-1.5 py-0.5 rounded">
          {percentageBadge}%
        </div>
      )}
      {/* Corner badge for counts/labels. If percentage badge exists, place this on bottom-left to avoid overlap. */}
      {cornerBadgeText && (
        <div className={`absolute bottom-1.5 ${percentageBadge ? 'left-1.5' : 'right-1.5'} bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[9px] font-semibold px-1.5 py-0.5 rounded`}>
          {cornerBadgeText}
        </div>
      )}
      <div className="flex justify-between items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-[10px] md:text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
            {title}
          </p>
          <h3 className="text-[13px] md:text-sm font-bold text-slate-900 dark:text-white mt-0.5 leading-tight tabular-nums whitespace-nowrap overflow-hidden text-ellipsis">
            {value}
          </h3>
        </div>
        <div className={`p-1.5 rounded-lg flex-shrink-0 ${
          iconColor === 'green' 
            ? 'bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400'
            : iconColor === 'blue'
            ? 'bg-blue-50 dark:bg-blue-900/30 text-bk-blue dark:text-blue-400'
            : iconColor === 'red'
            ? 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400'
            : trend === 'up' 
            ? 'bg-blue-50 dark:bg-blue-900/30 text-bk-blue dark:text-blue-400' 
            : 'bg-yellow-50 dark:bg-yellow-900/30 text-bk-yellow dark:text-yellow-400'
        }`}>
          <Icon size={16} />
        </div>
      </div>
      {(trendValue || subtext) && (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          {trendValue && (
          <span className={`text-[10px] font-medium flex items-center ${trend === 'up' ? 'text-green-500' : 'text-red-500'}`}>
            {trend === 'up' ? <TrendingUp size={12} className="mr-1" /> : <TrendingDown size={12} className="mr-1" />}
            {trendValue}
          </span>
          )}
          {subtext && (
            <span className="text-[9px] text-slate-400 leading-tight">
              {subtext}
            </span>
          )}
        </div>
      )}
    </Card>
  );
};