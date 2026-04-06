export const RATE_LIMITS = {
  shopify: {
    maxRequestsPerSecond: 4,       // REST: 2/sec, GraphQL: 50 points/sec ≈ 4 simple queries
    maxRetries: 3,
    retryBaseDelayMs: 1000,
  },
  meta: {
    maxRequestsPerHour: 200,       // Per ad account rate limit
    batchSize: 50,                  // Max items per batch request
    maxRetries: 3,
    retryBaseDelayMs: 2000,
  },
  claude: {
    maxRequestsPerMinute: 50,
    maxTokensPerRequest: 4096,
    maxRetries: 2,
    retryBaseDelayMs: 5000,
  },
} as const;

export const API_VERSIONS = {
  shopify: '2024-10',
  meta: 'v19.0',
} as const;

export const OPTIMIZATION_DEFAULTS = {
  minImpressionsForScoring: 100,
  minClicksForScoring: 10,
  lookbackDays: 7,
  budgetShiftMaxPct: 25,
  explorationRate: 0.2,
  scoringWeights: {
    roas: 0.4,
    cpa: 0.3,
    ctr: 0.2,
    recency: 0.1,
  },
  anomalyZScoreThreshold: 2.5,
  thompsonSamplingPriorAlpha: 1,
  thompsonSamplingPriorBeta: 1,
} as const;
