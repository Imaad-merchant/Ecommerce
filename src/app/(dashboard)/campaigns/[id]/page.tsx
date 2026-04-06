'use client';

import Link from 'next/link';
import { ArrowLeft, TrendingUp, DollarSign, ShoppingCart, Users } from 'lucide-react';
import KpiCard from '@/components/dashboard/kpi-card';
import SpendRevenueChart from '@/components/charts/spend-revenue-chart';
import { cn } from '@/lib/utils';

const adsets = [
  { id: '1', name: 'W25-34 Interest Stack', status: 'ACTIVE', spend: 89, roas: 4.12, impressions: 12400, ctr: 2.8, cpa: 14.2 },
  { id: '2', name: 'M25-44 Lookalike 1%', status: 'ACTIVE', spend: 67, roas: 3.87, impressions: 9800, ctr: 2.1, cpa: 16.8 },
  { id: '3', name: 'Retargeting 7d', status: 'ACTIVE', spend: 45, roas: 5.21, impressions: 5600, ctr: 4.3, cpa: 9.5 },
  { id: '4', name: 'Broad Auto', status: 'LEARNING', spend: 34, roas: 1.89, impressions: 8200, ctr: 1.4, cpa: 22.1 },
  { id: '5', name: 'W45-54 Interest', status: 'PAUSED', spend: 0, roas: 1.12, impressions: 0, ctr: 0.9, cpa: 31.4 },
];

const statusStyles: Record<string, string> = {
  ACTIVE: 'bg-green-100 text-green-700',
  LEARNING: 'bg-blue-100 text-blue-700',
  PAUSED: 'bg-amber-100 text-amber-700',
};

export default function CampaignDetailPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/campaigns" className="rounded-lg p-1.5 text-surface-800/60 transition-colors hover:bg-surface-100 hover:text-surface-900">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h2 className="text-2xl font-bold text-surface-900">Summer Collection</h2>
          <p className="mt-0.5 text-sm text-surface-800/60">Campaign ID: camp_01 | Created Mar 15, 2026</p>
        </div>
        <span className="ml-auto rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
          ACTIVE
        </span>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Campaign ROAS" value="4.21x" change={8.3} icon={TrendingUp} iconBg="bg-green-100" iconColor="text-green-600" />
        <KpiCard title="Spend Today" value="$187" change={-5.1} icon={DollarSign} iconBg="bg-blue-100" iconColor="text-blue-600" />
        <KpiCard title="Revenue Today" value="$787" change={12.4} icon={ShoppingCart} iconBg="bg-purple-100" iconColor="text-purple-600" />
        <KpiCard title="Audience Reach" value="48.2K" change={15.2} icon={Users} iconBg="bg-amber-100" iconColor="text-amber-600" />
      </div>

      {/* Spend Chart */}
      <SpendRevenueChart />

      {/* Adsets Table */}
      <div className="card">
        <h3 className="mb-4 text-sm font-semibold text-surface-900">Ad Sets</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-200">
                <th className="pb-3 text-left font-medium text-surface-800/60">Ad Set</th>
                <th className="pb-3 text-left font-medium text-surface-800/60">Status</th>
                <th className="pb-3 text-right font-medium text-surface-800/60">Spend</th>
                <th className="pb-3 text-right font-medium text-surface-800/60">ROAS</th>
                <th className="pb-3 text-right font-medium text-surface-800/60">Impressions</th>
                <th className="pb-3 text-right font-medium text-surface-800/60">CTR</th>
                <th className="pb-3 text-right font-medium text-surface-800/60">CPA</th>
              </tr>
            </thead>
            <tbody>
              {adsets.map((a) => (
                <tr key={a.id} className="border-b border-surface-200 last:border-0 hover:bg-surface-50">
                  <td className="py-3 font-medium text-surface-900">{a.name}</td>
                  <td className="py-3">
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusStyles[a.status])}>
                      {a.status}
                    </span>
                  </td>
                  <td className="py-3 text-right text-surface-800">${a.spend}</td>
                  <td className="py-3 text-right font-semibold text-surface-900">{a.roas}x</td>
                  <td className="py-3 text-right text-surface-800">{a.impressions.toLocaleString()}</td>
                  <td className="py-3 text-right text-surface-800">{a.ctr}%</td>
                  <td className="py-3 text-right text-surface-800">${a.cpa}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
