'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/components/ui/utils';
import {
  LayoutDashboard,
  Megaphone,
  ImagePlus,
  ShoppingBag,
  DollarSign,
  Activity,
  BarChart3,
  Settings,
  Shield,
  Plug,
  Zap,
  PauseCircle,
} from 'lucide-react';

const navigation = [
  { name: 'Overview', href: '/', icon: LayoutDashboard },
  { name: 'Campaigns', href: '/campaigns', icon: Megaphone },
  { name: 'Ad Variations', href: '/ads', icon: ImagePlus },
  { name: 'Products', href: '/products', icon: ShoppingBag },
  { name: 'Budget', href: '/budget', icon: DollarSign },
  { name: 'Activity Log', href: '/activity', icon: Activity },
  { name: 'Analytics', href: '/analytics', icon: BarChart3 },
];

const settingsNav = [
  { name: 'Integrations', href: '/settings/integrations', icon: Plug },
  { name: 'Guardrails', href: '/settings/guardrails', icon: Shield },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-gray-200 flex flex-col">
      {/* Logo */}
      <div className="flex items-center gap-2 px-6 py-5 border-b border-gray-100">
        <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center">
          <Zap className="w-5 h-5 text-white" />
        </div>
        <span className="text-xl font-bold text-gray-900">AdPilot</span>
        <span className="ml-auto px-2 py-0.5 text-xs font-medium bg-green-100 text-green-700 rounded-full">
          AI
        </span>
      </div>

      {/* Agent Status */}
      <div className="mx-4 mt-4 p-3 rounded-lg bg-green-50 border border-green-200">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          <span className="text-sm font-medium text-green-800">Agent Active</span>
        </div>
        <p className="text-xs text-green-600 mt-1">Optimizing 24/7</p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 mt-4 px-3 space-y-1 overflow-y-auto">
        {navigation.map((item) => {
          const isActive = pathname === item.href ||
            (item.href !== '/' && pathname.startsWith(item.href));
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              )}
            >
              <item.icon className={cn('w-5 h-5', isActive ? 'text-brand-600' : 'text-gray-400')} />
              {item.name}
            </Link>
          );
        })}

        <div className="pt-4 mt-4 border-t border-gray-100">
          <p className="px-3 mb-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
            Settings
          </p>
          {settingsNav.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                )}
              >
                <item.icon className={cn('w-5 h-5', isActive ? 'text-brand-600' : 'text-gray-400')} />
                {item.name}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Emergency Pause */}
      <div className="p-4 border-t border-gray-100">
        <button className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 transition-colors text-sm font-medium">
          <PauseCircle className="w-4 h-4" />
          Emergency Pause
        </button>
      </div>
    </aside>
  );
}
