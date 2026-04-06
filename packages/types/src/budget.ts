export interface GuardrailConfig {
  maxDailySpend: number;
  maxBudgetShiftPct: number;
  minBudgetPerAdSet: number;
  maxBudgetPerAdSet: number;
  minActiveAds: number;
  maxActiveAds: number;
  pauseOnAnomalySpike: boolean;
  anomalySpendThreshold: number;
  anomalyCtrThreshold: number;
  requireApprovalAbove: number | null;
  minDataPointsForOptim: number;
}

export interface BudgetRuleConfig {
  name: string;
  ruleType: 'PERFORMANCE_GATE' | 'BUDGET_CAP' | 'ANOMALY_TRIGGER' | 'SCALING_RULE';
  metric: string;
  operator: 'gt' | 'lt' | 'gte' | 'lte' | 'eq';
  threshold: number;
  action: 'PAUSE_AD' | 'PAUSE_ADSET' | 'REDUCE_BUDGET' | 'INCREASE_BUDGET' | 'ALERT_ONLY' | 'KILL_SWITCH';
  actionValue?: number;
  lookbackHours: number;
  cooldownMinutes: number;
}

export interface AnomalyAlert {
  type: 'spend_spike' | 'ctr_drop' | 'cpa_spike' | 'zero_conversions';
  entityType: string;
  entityId: string;
  entityName: string;
  currentValue: number;
  expectedValue: number;
  deviation: number;
  severity: 'warning' | 'critical';
  autoActionTaken: string | null;
}
