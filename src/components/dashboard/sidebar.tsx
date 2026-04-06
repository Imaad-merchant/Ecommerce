'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Megaphone,
  Layers,
  Users,
  GitBranch,
  AlertTriangle,
  ScrollText,
  Image,
  DollarSign,
  Grid3X3,
  Settings,
  ChevronDown,
  Power,
  Menu,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { label: 'Campaigns', href: '/campaigns', icon: Megaphone },
  { label: 'Variants', href: '/variants', icon: Layers },
  { label: 'Audiences', href: '/audiences', icon: Users },
  { label: 'Attribution', href: '/attribution', icon: GitBranch },
  { label: 'Fatigue Monitor', href: '/fatigue', icon: AlertTriangle },
  { label: 'Agent Log', href: '/agent-log', icon: ScrollText },
  { label: 'Creative Library', href: '/creative-library', icon: Image },
  { label: 'Budget', href: '/budget', icon: DollarSign },
  { label: 'Heatmap', href: '/heatmap', icon: Grid3X3 },
  { label: 'Settings', href: '/settings/billing', icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  const sidebarContent = (
    <>
      {/* Workspace Switcher */}
      <div className="px-4 pt-5 pb-2">
        <button
          onClick={() => setWsOpen(!wsOpen)}
          className="flex w-full items-center justify-between rounded-lg bg-surface-800 px-3 py-2 text-sm text-white transition-colors hover:bg-surface-800/80"
        >
          <span className="truncate font-medium">Acme Commerce</span>
          <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', wsOpen && 'rotate-180')} />
        </button>
        {wsOpen && (
          <div className="mt-1 rounded-lg bg-surface-800 py-1">
            <button className="w-full px-3 py-2 text-left text-sm text-white/70 hover:bg-white/5 hover:text-white">
              Acme Commerce
            </button>
            <button className="w-full px-3 py-2 text-left text-sm text-white/70 hover:bg-white/5 hover:text-white">
              Beta Store
            </button>
            <hr className="my-1 border-white/10" />
            <button className="w-full px-3 py-2 text-left text-sm text-brand-400 hover:bg-white/5">
              + New Workspace
            </button>
          </div>
        )}
      </div>

      {/* Logo */}
      <div className="px-6 py-4">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-purple-600">
            <span className="text-sm font-bold text-white">A</span>
          </div>
          <span className="text-lg font-bold text-white">ADLOOP</span>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-brand-600/20 text-brand-400'
                  : 'text-white/60 hover:bg-white/5 hover:text-white'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Agent Status */}
      <div className="px-4 py-3">
        <div className="rounded-lg bg-surface-800 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
            </span>
            <span className="text-xs font-medium text-white/80">Agent Active</span>
          </div>
          <p className="mt-1 text-xs text-white/40">Last action 2m ago</p>
        </div>
      </div>

      {/* Kill Switch */}
      <div className="px-4 pb-4">
        <button className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-400 transition-colors hover:bg-red-500/20">
          <Power className="h-4 w-4" />
          Emergency Kill Switch
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile toggle */}
      <button
        onClick={() => setMobileOpen(true)}
        className="fixed left-4 top-4 z-50 rounded-lg bg-surface-900 p-2 text-white shadow-lg lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed left-0 top-0 z-50 flex h-screen w-64 flex-col bg-surface-900 transition-transform lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Mobile close */}
        <button
          onClick={() => setMobileOpen(false)}
          className="absolute right-3 top-3 text-white/60 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
        {sidebarContent}
      </aside>
    </>
  );
}
