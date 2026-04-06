import { DollarSign, Shield, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';

const DEMO_ALLOCATIONS = [
  { adSet: 'Broad Audience 18-35', campaign: 'Summer Collection', budget: 58, prevBudget: 45, score: 0.92, roas: 4.8, reason: 'Strong ROAS (4.8x)' },
  { adSet: 'Retargeting - Purchasers', campaign: 'Retargeting', budget: 45, prevBudget: 35, score: 0.89, roas: 6.1, reason: 'Best CPA performer' },
  { adSet: 'Interest: Fashion', campaign: 'Summer Collection', budget: 40, prevBudget: 40, score: 0.78, roas: 3.9, reason: 'Stable performance' },
  { adSet: 'Lookalike - Purchasers', campaign: 'Summer Collection', budget: 35, prevBudget: 40, score: 0.72, roas: 2.8, reason: 'Declining CTR' },
  { adSet: 'New Arrivals Test', campaign: 'Spring Clearance', budget: 22, prevBudget: 30, score: 0.61, roas: 1.5, reason: 'Below-breakeven ROAS' },
];

const DEMO_RULES = [
  { name: 'Pause if ROAS < 1x', metric: 'ROAS', operator: '<', threshold: '1.0', action: 'Pause Ad', active: true },
  { name: 'Scale if ROAS > 4x', metric: 'ROAS', operator: '>', threshold: '4.0', action: 'Increase Budget 20%', active: true },
  { name: 'CPA Guard', metric: 'CPA', operator: '>', threshold: '$50', action: 'Reduce Budget 25%', active: true },
  { name: 'Fatigue Alert', metric: 'Frequency', operator: '>', threshold: '3.0', action: 'Alert Only', active: true },
  { name: 'Zero Conversion Kill', metric: 'Conversions (48h)', operator: '=', threshold: '0', action: 'Pause Ad Set', active: false },
];

export default function BudgetPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Budget Optimization</h1>
          <p className="text-gray-500 mt-1">AI automatically reallocates budget every 4 hours</p>
        </div>
      </div>

      {/* Budget KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <KpiCard title="Total Daily Budget" value="$575.00" icon={DollarSign} iconColor="text-blue-600 bg-blue-50" />
        <KpiCard title="Avg ROAS" value="3.78x" change={12} icon={TrendingUp} iconColor="text-green-600 bg-green-50" trend="up" />
        <KpiCard title="Budget Shifts Today" value="8" icon={Shield} iconColor="text-purple-600 bg-purple-50" />
        <KpiCard title="Anomalies (7d)" value="2" icon={AlertTriangle} iconColor="text-red-600 bg-red-50" />
      </div>

      {/* Current Allocations */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Current Budget Allocations</h3>
        <div className="space-y-3">
          {DEMO_ALLOCATIONS.map((alloc, i) => {
            const change = alloc.budget - alloc.prevBudget;
            const changePct = ((change / alloc.prevBudget) * 100).toFixed(0);
            return (
              <div key={i} className="flex items-center gap-4 p-4 rounded-lg border border-gray-100">
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{alloc.adSet}</p>
                  <p className="text-xs text-gray-400">{alloc.campaign}</p>
                </div>
                {/* Budget Bar */}
                <div className="w-48">
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                    <span>${alloc.budget}/day</span>
                    <span className={change > 0 ? 'text-green-600' : change < 0 ? 'text-red-600' : 'text-gray-400'}>
                      {change > 0 ? '+' : ''}{changePct}%
                    </span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${alloc.roas >= 3 ? 'bg-green-500' : alloc.roas >= 1 ? 'bg-yellow-500' : 'bg-red-500'}`}
                      style={{ width: `${Math.min(100, (alloc.budget / 60) * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="text-right w-16">
                  <span className="text-sm font-semibold text-gray-900">{alloc.score.toFixed(2)}</span>
                  <p className="text-xs text-gray-400">Score</p>
                </div>
                <div className="text-right w-16">
                  <span className={`text-sm font-bold ${alloc.roas >= 3 ? 'text-green-600' : alloc.roas >= 1 ? 'text-yellow-600' : 'text-red-600'}`}>
                    {alloc.roas}x
                  </span>
                  <p className="text-xs text-gray-400">ROAS</p>
                </div>
                {change !== 0 && (
                  change > 0 ? <TrendingUp className="w-4 h-4 text-green-500" /> : <TrendingDown className="w-4 h-4 text-red-500" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Automation Rules */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">Automation Rules</h3>
          <button className="px-3 py-1.5 bg-brand-50 text-brand-700 rounded-lg hover:bg-brand-100 text-sm font-medium">
            + Add Rule
          </button>
        </div>
        <div className="space-y-2">
          {DEMO_RULES.map((rule, i) => (
            <div key={i} className="flex items-center gap-4 p-3 rounded-lg hover:bg-gray-50">
              <div className={`w-2 h-2 rounded-full ${rule.active ? 'bg-green-500' : 'bg-gray-300'}`} />
              <span className="font-medium text-sm text-gray-900 flex-1">{rule.name}</span>
              <span className="text-sm text-gray-500">{rule.metric} {rule.operator} {rule.threshold}</span>
              <span className="px-2.5 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-medium">{rule.action}</span>
              <button className="text-xs text-gray-400 hover:text-gray-600">{rule.active ? 'Disable' : 'Enable'}</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
