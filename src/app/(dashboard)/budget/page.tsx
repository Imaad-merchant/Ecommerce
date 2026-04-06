'use client';

import { useState } from 'react';
import { Power, Shield, AlertTriangle, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

const variantAllocations = [
  { name: 'Variant #7 (Winner)', pct: 28, color: '#22c55e' },
  { name: 'Variant #4 (Curiosity)', pct: 18, color: '#f59e0b' },
  { name: 'Variant #1 (Social Proof)', pct: 16, color: '#8b5cf6' },
  { name: 'Variant #2 (Urgency)', pct: 14, color: '#ef4444' },
  { name: 'Variant #5 (Problem-Sol)', pct: 12, color: '#10b981' },
  { name: 'Others (3 variants)', pct: 12, color: '#94a3b8' },
];

export default function BudgetPage() {
  const [dailyCap, setDailyCap] = useState(1500);
  const [floor, setFloor] = useState(5);
  const [ceiling, setCeiling] = useState(60);
  const [approvalMode, setApprovalMode] = useState<'auto' | 'approve'>('auto');
  const [anomalyThreshold, setAnomalyThreshold] = useState(30);
  const [minImpressions, setMinImpressions] = useState(500);
  const [banditInterval, setBanditInterval] = useState(6);
  const [winnerThreshold, setWinnerThreshold] = useState(95);
  const [killThreshold, setKillThreshold] = useState(1.0);
  const [killed, setKilled] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">Budget Controls</h2>
        <p className="mt-1 text-sm text-surface-800/60">
          Configure spending limits, allocation rules, and agent behavior
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Left column */}
        <div className="space-y-6">
          {/* Daily Cap */}
          <div className="card">
            <h3 className="text-sm font-semibold text-surface-900">Daily Budget Cap</h3>
            <p className="mt-1 text-xs text-surface-800/50">Maximum daily spend across all campaigns</p>
            <div className="mt-4 flex items-center gap-3">
              <span className="text-sm text-surface-800/60">$</span>
              <input
                type="number"
                value={dailyCap}
                onChange={(e) => setDailyCap(Number(e.target.value))}
                className="input w-32"
              />
              <span className="text-sm text-surface-800/60">/ day</span>
            </div>
          </div>

          {/* Floor & Ceiling */}
          <div className="card space-y-4">
            <h3 className="text-sm font-semibold text-surface-900">Per-Variant Allocation Limits</h3>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs text-surface-800/60">Floor (minimum per variant)</label>
                <span className="text-sm font-semibold text-surface-900">{floor}%</span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                value={floor}
                onChange={(e) => setFloor(Number(e.target.value))}
                className="mt-2 w-full accent-brand-500"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs text-surface-800/60">Ceiling (maximum per variant)</label>
                <span className="text-sm font-semibold text-surface-900">{ceiling}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                value={ceiling}
                onChange={(e) => setCeiling(Number(e.target.value))}
                className="mt-2 w-full accent-brand-500"
              />
            </div>
          </div>

          {/* Approval Mode */}
          <div className="card">
            <h3 className="text-sm font-semibold text-surface-900">Agent Approval Mode</h3>
            <p className="mt-1 text-xs text-surface-800/50">Control how the agent makes decisions</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                onClick={() => setApprovalMode('auto')}
                className={cn(
                  'rounded-lg border-2 p-4 text-left transition-colors',
                  approvalMode === 'auto' ? 'border-brand-500 bg-brand-50' : 'border-surface-200 hover:border-brand-300'
                )}
              >
                <Shield className={cn('h-5 w-5', approvalMode === 'auto' ? 'text-brand-600' : 'text-surface-800/40')} />
                <p className="mt-2 text-sm font-semibold text-surface-900">Full Auto</p>
                <p className="mt-1 text-xs text-surface-800/50">Agent executes all decisions autonomously</p>
              </button>
              <button
                onClick={() => setApprovalMode('approve')}
                className={cn(
                  'rounded-lg border-2 p-4 text-left transition-colors',
                  approvalMode === 'approve' ? 'border-brand-500 bg-brand-50' : 'border-surface-200 hover:border-brand-300'
                )}
              >
                <Settings className={cn('h-5 w-5', approvalMode === 'approve' ? 'text-brand-600' : 'text-surface-800/40')} />
                <p className="mt-2 text-sm font-semibold text-surface-900">Suggest + Approve</p>
                <p className="mt-1 text-xs text-surface-800/50">Agent suggests, you approve critical actions</p>
              </button>
            </div>
          </div>

          {/* Kill Switch */}
          <div className={cn('rounded-xl border-2 p-6 text-center transition-colors', killed ? 'border-red-500 bg-red-50' : 'border-red-200 bg-white')}>
            <Power className={cn('mx-auto h-10 w-10', killed ? 'text-red-500' : 'text-red-300')} />
            <h3 className="mt-3 text-lg font-bold text-surface-900">Emergency Kill Switch</h3>
            <p className="mt-1 text-sm text-surface-800/50">
              {killed ? 'All ad spend is PAUSED. Click to resume.' : 'Instantly pause all ad spend across all campaigns.'}
            </p>
            <button
              onClick={() => setKilled(!killed)}
              className={cn(
                'mt-4 w-full rounded-lg px-6 py-3 text-sm font-bold transition-colors',
                killed
                  ? 'bg-green-600 text-white hover:bg-green-700'
                  : 'bg-red-600 text-white hover:bg-red-700'
              )}
            >
              {killed ? 'Resume All Spending' : 'KILL ALL SPENDING'}
            </button>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          {/* Anomaly Threshold */}
          <div className="card">
            <h3 className="text-sm font-semibold text-surface-900">Anomaly Detection Threshold</h3>
            <p className="mt-1 text-xs text-surface-800/50">Alert when metrics deviate beyond this percentage</p>
            <div className="mt-4 flex items-center gap-3">
              <input
                type="range"
                min={10}
                max={100}
                value={anomalyThreshold}
                onChange={(e) => setAnomalyThreshold(Number(e.target.value))}
                className="flex-1 accent-brand-500"
              />
              <span className="w-12 text-right text-sm font-semibold text-surface-900">{anomalyThreshold}%</span>
            </div>
          </div>

          {/* Bandit Config */}
          <div className="card space-y-4">
            <h3 className="text-sm font-semibold text-surface-900">Bandit Configuration</h3>
            <p className="text-xs text-surface-800/50">Thompson Sampling parameters for variant optimization</p>

            <div>
              <label className="text-xs text-surface-800/60">Min impressions before reallocation</label>
              <input
                type="number"
                value={minImpressions}
                onChange={(e) => setMinImpressions(Number(e.target.value))}
                className="input mt-1"
              />
            </div>
            <div>
              <label className="text-xs text-surface-800/60">Reallocation interval (hours)</label>
              <input
                type="number"
                value={banditInterval}
                onChange={(e) => setBanditInterval(Number(e.target.value))}
                className="input mt-1"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs text-surface-800/60">Winner declaration threshold</label>
                <span className="text-xs font-medium text-surface-800">{winnerThreshold}%</span>
              </div>
              <input
                type="range"
                min={80}
                max={99}
                value={winnerThreshold}
                onChange={(e) => setWinnerThreshold(Number(e.target.value))}
                className="mt-1 w-full accent-brand-500"
              />
            </div>
            <div>
              <label className="text-xs text-surface-800/60">Kill threshold (ROAS below)</label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="number"
                  step={0.1}
                  value={killThreshold}
                  onChange={(e) => setKillThreshold(Number(e.target.value))}
                  className="input w-24"
                />
                <span className="text-sm text-surface-800/60">x ROAS</span>
              </div>
            </div>
          </div>

          {/* Current Allocation */}
          <div className="card">
            <h3 className="mb-4 text-sm font-semibold text-surface-900">Current Budget Allocation</h3>
            {/* Stacked bar */}
            <div className="mb-4 flex h-8 overflow-hidden rounded-lg">
              {variantAllocations.map((v) => (
                <div
                  key={v.name}
                  className="flex items-center justify-center text-[10px] font-bold text-white transition-all"
                  style={{ width: `${v.pct}%`, backgroundColor: v.color }}
                  title={`${v.name}: ${v.pct}%`}
                >
                  {v.pct >= 10 && `${v.pct}%`}
                </div>
              ))}
            </div>
            <div className="space-y-2">
              {variantAllocations.map((v) => (
                <div key={v.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: v.color }} />
                    <span className="text-surface-800/70">{v.name}</span>
                  </div>
                  <span className="font-semibold text-surface-900">{v.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
