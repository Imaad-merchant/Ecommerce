import { KpiCard } from '@/components/dashboard/kpi-card';
import { SpendRevenueChart } from '@/components/charts/spend-revenue-chart';
import { RoasChart } from '@/components/charts/roas-chart';
import {
  DollarSign,
  TrendingUp,
  Target,
  Layers,
  Zap,
  ArrowUpRight,
  Clock,
} from 'lucide-react';

export default function OverviewPage() {
  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500 mt-1">Your AI agent is running. Last optimization: 12 min ago</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-50 text-green-700 text-sm font-medium">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            Agent Active
          </div>
          <button className="px-4 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition-colors text-sm font-medium flex items-center gap-2">
            <Zap className="w-4 h-4" />
            Generate Ads
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <KpiCard
          title="Today's Spend"
          value="$487.32"
          change={-12.3}
          changeLabel="vs yesterday"
          icon={DollarSign}
          iconColor="text-blue-600 bg-blue-50"
          trend="down"
        />
        <KpiCard
          title="Today's Revenue"
          value="$1,842.50"
          change={23.1}
          changeLabel="vs yesterday"
          icon={TrendingUp}
          iconColor="text-green-600 bg-green-50"
          trend="up"
        />
        <KpiCard
          title="ROAS (7d)"
          value="3.78x"
          change={8.4}
          changeLabel="vs prior 7d"
          icon={Target}
          iconColor="text-purple-600 bg-purple-50"
          trend="up"
        />
        <KpiCard
          title="Active Variations"
          value="142"
          change={15}
          changeLabel="new this week"
          icon={Layers}
          iconColor="text-orange-600 bg-orange-50"
          trend="up"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SpendRevenueChart />
        <RoasChart />
      </div>

      {/* Recent Agent Decisions */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">Recent Agent Decisions</h3>
          <a href="/activity" className="text-sm text-brand-600 hover:text-brand-700 flex items-center gap-1">
            View all <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
        <div className="space-y-3">
          {[
            { time: '12 min ago', action: 'Budget increased', detail: 'Summer Collection ad set: $45/day → $58/day', reason: 'ROAS 4.2x (best performer)', type: 'success' },
            { time: '12 min ago', action: 'Budget decreased', detail: 'Accessories ad set: $30/day → $22/day', reason: 'CPA $42 exceeds $35 target', type: 'warning' },
            { time: '45 min ago', action: '8 new variations generated', detail: 'For "Premium Wireless Earbuds"', reason: 'Daily generation cycle', type: 'info' },
            { time: '2 hours ago', action: 'Ad paused', detail: 'Hoodie - Social Proof variant', reason: 'CTR dropped 65% (creative fatigue)', type: 'error' },
            { time: '4 hours ago', action: 'Anomaly detected', detail: 'Spring Sale campaign: spend rate 2.3x normal', reason: 'Auto-paused for review', type: 'error' },
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-4 p-3 rounded-lg hover:bg-gray-50 transition-colors">
              <div className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${
                item.type === 'success' ? 'bg-green-500' :
                item.type === 'warning' ? 'bg-yellow-500' :
                item.type === 'error' ? 'bg-red-500' :
                'bg-blue-500'
              }`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-medium text-sm text-gray-900">{item.action}</span>
                  <span className="text-xs text-gray-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />{item.time}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mt-0.5">{item.detail}</p>
                <p className="text-xs text-gray-400 mt-0.5">{item.reason}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
