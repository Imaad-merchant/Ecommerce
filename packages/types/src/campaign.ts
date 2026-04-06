export interface CampaignCreateInput {
  name: string;
  objective: string;
  dailyBudget: number;
  lifetimeBudget?: number;
  startDate?: string;
  endDate?: string;
  targeting?: Record<string, unknown>;
  productIds?: string[];
}

export interface BudgetAllocationProposal {
  adSetId: string;
  adSetName: string;
  currentBudget: number;
  proposedBudget: number;
  changePct: number;
  reason: string;
  score: number;
  metrics: {
    roas: number | null;
    cpa: number | null;
    ctr: number | null;
    impressions: number;
    conversions: number;
    spend: number;
    revenue: number;
  };
}

export interface OptimizationResult {
  storeId: string;
  timestamp: string;
  proposals: BudgetAllocationProposal[];
  applied: BudgetAllocationProposal[];
  blocked: { proposal: BudgetAllocationProposal; reason: string }[];
  pendingApproval: BudgetAllocationProposal[];
  totalBudgetBefore: number;
  totalBudgetAfter: number;
}

export interface AdPerformanceSummary {
  adId: string;
  variationId: string;
  productTitle: string;
  headline: string;
  impressions: number;
  clicks: number;
  conversions: number;
  spend: number;
  revenue: number;
  roas: number | null;
  cpa: number | null;
  ctr: number | null;
  score: number;
  trend: 'improving' | 'declining' | 'stable' | 'new';
}
