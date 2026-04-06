'use client';

import KpiCard from '@/components/dashboard/kpi-card';
import SpendRevenueChart from '@/components/charts/spend-revenue-chart';
import RoasTrendChart from '@/components/charts/roas-trend-chart';
import DecisionFeed, { demoDecisions } from '@/components/dashboard/decision-feed';
import FatigueAlerts from '@/components/dashboard/fatigue-alert';
import { TrendingUp, DollarSign, ShoppingCart, Layers } from 'lucide-react';

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">Dashboard</h2>
        <p className="mt-1 text-sm text-surface-800/60">
          Real-time overview of your ad performance
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Live ROAS"
          value="3.42x"
          change={12.5}
          icon={TrendingUp}
          iconBg="bg-green-100"
          iconColor="text-green-600"
        />
        <KpiCard
          title="Today's Spend"
          value="$1,247"
          change={-3.2}
          icon={DollarSign}
          iconBg="bg-blue-100"
          iconColor="text-blue-600"
        />
        <KpiCard
          title="Today's Revenue"
          value="$4,268"
          change={8.7}
          icon={ShoppingCart}
          iconBg="bg-purple-100"
          iconColor="text-purple-600"
        />
        <KpiCard
          title="Active Variants"
          value="47"
          change={4.3}
          icon={Layers}
          iconBg="bg-amber-100"
          iconColor="text-amber-600"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <SpendRevenueChart />
        <RoasTrendChart />
      </div>

      {/* Decision Feed + Fatigue */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <div className="card">
            <h3 className="mb-4 text-sm font-semibold text-surface-900">
              Recent Agent Decisions
            </h3>
            <DecisionFeed decisions={demoDecisions} maxItems={5} />
          </div>
        </div>
        <div className="card">
          <h3 className="mb-4 text-sm font-semibold text-surface-900">
            Fatigue Alerts
          </h3>
          <FatigueAlerts />
        </div>
      </div>
    </div>
  );
}
