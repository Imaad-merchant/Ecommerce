'use client';

import { useState } from 'react';
import DecisionFeed from '@/components/dashboard/decision-feed';
import { cn } from '@/lib/utils';
import {
  DollarSign,
  Pause,
  XCircle,
  Trophy,
  AlertTriangle,
  Zap,
} from 'lucide-react';

type DecisionType = 'all' | 'budget' | 'pause' | 'kill' | 'winner' | 'fatigue' | 'anomaly';

const allDecisions = [
  { id: '1', type: 'budget' as const, timestamp: '2 min ago', reason: 'Reallocated 15% budget from Variant #12 to Variant #7 because V7 ROAS (4.2x) exceeds V12 (1.8x) by 133% over the last 6 hours with statistical confidence p<0.05.', entity: 'Variant #7', severity: 'INFO' as const, canRollback: true },
  { id: '2', type: 'winner' as const, timestamp: '18 min ago', reason: 'Declared Variant #7 as winner for "Summer Collection" campaign. Thompson Sampling posterior probability of being best exceeds 95% threshold after 12,400 impressions.', entity: 'Summer Collection', severity: 'INFO' as const },
  { id: '3', type: 'fatigue' as const, timestamp: '1 hr ago', reason: 'Variant #3 approaching fatigue: CTR declined 23% over 5 days (from 3.2% to 2.46%), frequency reached 4.1x. Estimated creative exhaustion in 2 days.', entity: 'Variant #3', severity: 'WARNING' as const },
  { id: '4', type: 'kill' as const, timestamp: '2 hr ago', reason: 'Killed Variant #15: ROAS dropped below 1.0x kill threshold for 3 consecutive hours. Spend of $89 generated only $62 in revenue. Budget reallocated to top performers.', entity: 'Variant #15', severity: 'CRITICAL' as const, canRollback: true },
  { id: '5', type: 'anomaly' as const, timestamp: '3 hr ago', reason: 'Anomaly detected: CPM spiked 45% on adset "W25-34 Interest Stack" in the last 30 minutes. Likely auction competition increase. Monitoring before taking action.', entity: 'W25-34 Interest Stack', severity: 'WARNING' as const },
  { id: '6', type: 'budget' as const, timestamp: '4 hr ago', reason: 'Increased daily budget cap from $450 to $520 for "New Arrivals Q3" campaign. Performance exceeding targets (ROAS 4.1x vs 3.5x target) with room to scale.', entity: 'New Arrivals Q3', severity: 'INFO' as const, canRollback: true },
  { id: '7', type: 'pause' as const, timestamp: '5 hr ago', reason: 'Paused adset "M55-64 Broad" due to CPA exceeding 2x target ($42 vs $21 target) after 1,200 impressions. Insufficient conversion volume to justify continued spend.', entity: 'M55-64 Broad', severity: 'WARNING' as const, canRollback: true },
  { id: '8', type: 'winner' as const, timestamp: '6 hr ago', reason: 'Promoted "Curiosity" angle variant to primary position. 3.45% CTR significantly outperforms other angles (avg 2.1%). Copy score: 83/100.', entity: 'Variant #4', severity: 'INFO' as const },
  { id: '9', type: 'kill' as const, timestamp: '8 hr ago', reason: 'Emergency kill: Variant #22 spend accelerating with 0 conversions after $45 spend. Pattern matches bot traffic signature. Ad reported to Meta for review.', entity: 'Variant #22', severity: 'CRITICAL' as const },
  { id: '10', type: 'budget' as const, timestamp: '10 hr ago', reason: 'Dayparting adjustment: Reduced bids 30% for 11PM-6AM window on "Summer Collection". Conversion rate drops 65% during these hours based on 14-day analysis.', entity: 'Summer Collection', severity: 'INFO' as const, canRollback: true },
  { id: '11', type: 'fatigue' as const, timestamp: '12 hr ago', reason: 'Auto-refreshed Variant #8 creative. Old CTR: 1.2% (fatigued). New variant generated with "Problem-Solution" angle targeting same demographic.', entity: 'Variant #8', severity: 'INFO' as const },
  { id: '12', type: 'anomaly' as const, timestamp: '14 hr ago', reason: 'Revenue attribution lag detected: Shopify webhook delayed 12 minutes. ROAS calculations temporarily affected. Resolved automatically when data synced.', entity: 'System', severity: 'WARNING' as const },
];

const typeFilters: { value: DecisionType; label: string; icon: typeof DollarSign }[] = [
  { value: 'all', label: 'All', icon: Zap },
  { value: 'budget', label: 'Budget', icon: DollarSign },
  { value: 'pause', label: 'Pause', icon: Pause },
  { value: 'kill', label: 'Kill', icon: XCircle },
  { value: 'winner', label: 'Winner', icon: Trophy },
  { value: 'fatigue', label: 'Fatigue', icon: AlertTriangle },
  { value: 'anomaly', label: 'Anomaly', icon: Zap },
];

export default function AgentLogPage() {
  const [filter, setFilter] = useState<DecisionType>('all');

  const filtered = filter === 'all'
    ? allDecisions
    : allDecisions.filter((d) => d.type === filter);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">Agent Decision Log</h2>
        <p className="mt-1 text-sm text-surface-800/60">
          Complete history of all autonomous agent actions with explainability
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {typeFilters.map((f) => {
          const Icon = f.icon;
          return (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                filter === f.value
                  ? 'bg-brand-600 text-white'
                  : 'bg-surface-100 text-surface-800/60 hover:bg-surface-200'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {f.label}
              <span className={cn(
                'ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                filter === f.value ? 'bg-white/20' : 'bg-surface-200'
              )}>
                {f.value === 'all' ? allDecisions.length : allDecisions.filter(d => d.type === f.value).length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Feed */}
      <DecisionFeed decisions={filtered} showRollback={true} />

      {filtered.length === 0 && (
        <div className="py-12 text-center text-sm text-surface-800/40">
          No decisions match the selected filter.
        </div>
      )}
    </div>
  );
}
