import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, type LucideIcon } from 'lucide-react';

interface KpiCardProps {
  title: string;
  value: string;
  change: number;
  icon: LucideIcon;
  iconColor?: string;
  iconBg?: string;
}

export default function KpiCard({
  title,
  value,
  change,
  icon: Icon,
  iconColor = 'text-brand-600',
  iconBg = 'bg-brand-100',
}: KpiCardProps) {
  const isPositive = change >= 0;

  return (
    <div className="card flex items-start justify-between">
      <div className="space-y-2">
        <p className="text-sm font-medium text-surface-800/60">{title}</p>
        <p className="text-2xl font-bold tracking-tight text-surface-900 sm:text-3xl">{value}</p>
        <div className="flex items-center gap-1">
          {isPositive ? (
            <TrendingUp className="h-3.5 w-3.5 text-green-600" />
          ) : (
            <TrendingDown className="h-3.5 w-3.5 text-red-500" />
          )}
          <span
            className={cn(
              'text-sm font-medium',
              isPositive ? 'text-green-600' : 'text-red-500'
            )}
          >
            {isPositive ? '+' : ''}{change}%
          </span>
          <span className="text-xs text-surface-800/40">vs yesterday</span>
        </div>
      </div>
      <div className={cn('rounded-xl p-3', iconBg)}>
        <Icon className={cn('h-5 w-5', iconColor)} />
      </div>
    </div>
  );
}
