'use client';

import Sidebar from '@/components/dashboard/sidebar';
import { Bell, Search } from 'lucide-react';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex flex-1 flex-col lg:ml-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-surface-200 bg-white/80 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3 pl-10 lg:pl-0">
            <h1 className="text-sm font-semibold text-surface-900">Acme Commerce</h1>
            <span className="hidden rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-700 sm:inline-flex">
              Live
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative hidden sm:block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-800/40" />
              <input
                type="text"
                placeholder="Search..."
                className="h-8 w-48 rounded-lg border border-surface-200 bg-surface-50 pl-9 pr-3 text-sm text-surface-900 placeholder:text-surface-800/40 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
            <button className="relative rounded-lg p-2 text-surface-800/60 transition-colors hover:bg-surface-50 hover:text-surface-900">
              <Bell className="h-4 w-4" />
              <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
                3
              </span>
            </button>
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-brand-500 to-purple-600 flex items-center justify-center">
              <span className="text-xs font-bold text-white">IM</span>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
