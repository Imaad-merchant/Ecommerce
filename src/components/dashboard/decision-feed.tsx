'use client';

import {
  DollarSign,
  Pause,
  XCircle,
  Trophy,
  AlertTriangle,
  Zap,
  RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type Severity = 'INFO' | 'WARNING' | 'CRITICAL';
type DecisionType = 'budget' | 'pause' | 'kill' | 'winner' | 'fatigue' | 'anomaly';

interface Decision {
  id: string;
  type: DecisionType;
  timestamp: string;
  reason: string;
  entity: string;
  entityHref?: string;
  severity: Severity;
  canRollback?: boolean;
}

const typeIcons: Record<DecisionType, typeof DollarSign> = {
  budget: DollarSign,
  pause: Pause,
  kill: XCircle,
  winner: Trophy,
  fatigue: AlertTriangle,
  anomaly: Zap,
};

const typeColors: Record<DecisionType, string> = {
  budget: 'bg-blue-100 text-blue-600',
  pause: 'bg-amber-100 text-amber-600',
  kill: 'bg-red-100 text-red-600',
  winner: 'bg-green-100 text-green-600',
  fatigue: 'bg-orange-100 text-orange-600',
  anomaly: 'bg-purple-100 text-purple-600',
};

const severityStyles: Record<Severity, string> = {
  INFO: 'bg-surface-100 text-surface-800',
  WARNING: 'bg-amber-100 text-amber-700',
  CRITICAL: 'bg-red-100 text-red-700',
};

interface DecisionFeedProps {
  decisions: Decision[];
  maxItems?: number;
  showRollback?: boolean;
}

export const demoDecisions: Decision[] = [
  {
    id: '1',
    type: 'budget',
    timestamp: '2 min ago',
    reason: 'Reallocated 15% budget from Variant #12 to Variant #7 because V7 ROAS (4.2x) exceeds V12 (1.8x) by 133% over the last 6 hours with statistical confidence p<0.05.',
    entity: 'Variant #7',
    entityHref: '/variants',
    severity: 'INFO',
    canRollback: true,
  },
  {
    id: '2',
    type: 'winner',
    timestamp: '18 min ago',
    reason: 'Declared Variant #7 as winner for "Summer Collection" campaign. Thompson Sampling posterior probability of being best exceeds 95% threshold after 12,400 impressions.',
    entity: 'Summer Collection',
    entityHref: '/campaigns',
    severity: 'INFO',
  },
  {
    id: '3',
    type: 'fatigue',
    timestamp: '1 hr ago',
    reason: 'Variant #3 approaching fatigue: CTR declined 23% over 5 days (from 3.2% to 2.46%), frequency reached 4.1x. Estimated creative exhaustion in 2 days.',
    entity: 'Variant #3',
    entityHref: '/variants',
    severity: 'WARNING',
    canRollback: false,
  },
  {
    id: '4',
    type: 'kill',
    timestamp: '2 hr ago',
    reason: 'Killed Variant #15: ROAS dropped below 1.0x kill threshold for 3 consecutive hours. Spend of $89 generated only $62 in revenue. Budget reallocated to top performers.',
    entity: 'Variant #15',
    entityHref: '/variants',
    severity: 'CRITICAL',
    canRollback: true,
  },
  {
    id: '5',
    type: 'anomaly',
    timestamp: '3 hr ago',
    reason: 'Anomaly detected: CPM spiked 45% on adset "W25-34 Interest Stack" in the last 30 minutes. Likely auction competition increase. Monitoring before taking action.',
    entity: 'W25-34 Interest Stack',
    entityHref: '/audiences',
    severity: 'WARNING',
  },
];

export default function DecisionFeed({
  decisions,
  maxItems,
  showRollback = true,
}: DecisionFeedProps) {
  const items = maxItems ? decisions.slice(0, maxItems) : decisions;

  return (
    <div className="space-y-3">
      {items.map((d) => {
        const Icon = typeIcons[d.type];
        return (
          <div
            key={d.id}
            className="flex gap-3 rounded-lg border border-surface-200 bg-white p-3 transition-colors hover:bg-surface-50"
          >
            <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', typeColors[d.type])}>
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-surface-800/50">{d.timestamp}</span>
                <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase', severityStyles[d.severity])}>
                  {d.severity}
                </span>
                <span className="text-xs font-medium text-brand-600">{d.entity}</span>
              </div>
              <p className="mt-1 text-sm text-surface-800/80 leading-relaxed">{d.reason}</p>
              {showRollback && d.canRollback && (
                <button className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-surface-800/50 transition-colors hover:text-brand-600">
                  <RotateCcw className="h-3 w-3" />
                  Rollback
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
