import { Clock, Filter, Zap, DollarSign, AlertTriangle, Pause, ImagePlus, TrendingUp } from 'lucide-react';

const DEMO_ACTIVITY = [
  { time: '12 min ago', actor: 'optimizer', action: 'BUDGET_REALLOCATED', severity: 'INFO', entity: 'Broad Audience 18-35', detail: '$45/day → $58/day', reason: 'ROAS 4.8x (best performer)', icon: DollarSign, color: 'text-green-600 bg-green-50' },
  { time: '12 min ago', actor: 'optimizer', action: 'BUDGET_REALLOCATED', severity: 'INFO', entity: 'New Arrivals Test', detail: '$30/day → $22/day', reason: 'CPA $42 exceeds target', icon: DollarSign, color: 'text-yellow-600 bg-yellow-50' },
  { time: '45 min ago', actor: 'agent', action: 'AD_VARIATIONS_GENERATED', severity: 'INFO', entity: 'Premium Wireless Earbuds', detail: '8 new variations', reason: 'Daily generation cycle', icon: ImagePlus, color: 'text-blue-600 bg-blue-50' },
  { time: '1 hour ago', actor: 'system', action: 'META_SYNC_COMPLETE', severity: 'DEBUG', entity: 'All campaigns', detail: '142 metrics updated', reason: 'Scheduled sync', icon: TrendingUp, color: 'text-gray-600 bg-gray-50' },
  { time: '2 hours ago', actor: 'optimizer', action: 'RULE_TRIGGERED_PAUSE_AD', severity: 'WARNING', entity: 'Hoodie - Social Proof', detail: 'Ad paused', reason: 'CTR dropped 65%', icon: Pause, color: 'text-orange-600 bg-orange-50' },
  { time: '4 hours ago', actor: 'anomaly-detector', action: 'ANOMALY_SPEND_SPIKE', severity: 'CRITICAL', entity: 'Spring Sale Campaign', detail: 'Spend rate 2.3x normal', reason: 'Auto-paused ad set', icon: AlertTriangle, color: 'text-red-600 bg-red-50' },
  { time: '4 hours ago', actor: 'optimizer', action: 'OPTIMIZATION_CYCLE_COMPLETE', severity: 'INFO', entity: 'All stores', detail: '6 proposals, 4 applied', reason: 'Scheduled optimization', icon: Zap, color: 'text-purple-600 bg-purple-50' },
  { time: '6 hours ago', actor: 'agent', action: 'STRATEGY_PROPOSED', severity: 'INFO', entity: '8 products', detail: 'New creative strategy', reason: 'Performance analysis', icon: Zap, color: 'text-brand-600 bg-brand-50' },
];

export default function ActivityPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Activity Log</h1>
          <p className="text-gray-500 mt-1">Complete audit trail of all agent decisions</p>
        </div>
        <button className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-2">
          <Filter className="w-4 h-4" /> Filter
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200">
        <div className="divide-y divide-gray-100">
          {DEMO_ACTIVITY.map((item, i) => (
            <div key={i} className="flex items-start gap-4 p-5 hover:bg-gray-50/50 transition-colors">
              <div className={`p-2 rounded-lg ${item.color}`}>
                <item.icon className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-900">{item.action.replace(/_/g, ' ')}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    item.severity === 'CRITICAL' ? 'bg-red-100 text-red-700' :
                    item.severity === 'WARNING' ? 'bg-yellow-100 text-yellow-700' :
                    item.severity === 'INFO' ? 'bg-blue-100 text-blue-700' :
                    'bg-gray-100 text-gray-500'
                  }`}>
                    {item.severity}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mt-1">
                  <span className="font-medium">{item.entity}</span> — {item.detail}
                </p>
                <p className="text-xs text-gray-400 mt-1">{item.reason}</p>
              </div>
              <div className="flex items-center gap-1 text-xs text-gray-400 flex-shrink-0">
                <Clock className="w-3 h-3" />
                {item.time}
              </div>
              <span className="text-xs text-gray-300 flex-shrink-0">{item.actor}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
