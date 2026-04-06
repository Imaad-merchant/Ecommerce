import { OPTIMIZATION_DEFAULTS } from '@adpilot/config';

interface AdMetrics {
  adId: string;
  adSetId: string;
  impressions: number;
  clicks: number;
  conversions: number;
  spend: number;
  revenue: number;
  daysActive: number;
}

interface ScoredAd {
  adId: string;
  adSetId: string;
  compositeScore: number;
  thompsonSample: number;
  roas: number | null;
  cpa: number | null;
  ctr: number | null;
  confidence: number; // 0-1, how confident we are in the score
  metrics: AdMetrics;
}

/**
 * Thompson Sampling-based scoring engine.
 *
 * New ads with limited data get exploration bonus (high variance samples).
 * Proven performers get stable scores based on actual metrics.
 * This naturally balances exploration vs exploitation.
 */
export class ScoringEngine {
  private weights: typeof OPTIMIZATION_DEFAULTS.scoringWeights;

  constructor(weights?: Partial<typeof OPTIMIZATION_DEFAULTS.scoringWeights>) {
    this.weights = { ...OPTIMIZATION_DEFAULTS.scoringWeights, ...weights };
  }

  scoreAll(ads: AdMetrics[]): ScoredAd[] {
    if (ads.length === 0) return [];

    // Compute raw metrics
    const withMetrics = ads.map(ad => ({
      ...ad,
      roas: ad.spend > 0 ? ad.revenue / ad.spend : null,
      cpa: ad.conversions > 0 ? ad.spend / ad.conversions : null,
      ctr: ad.impressions > 0 ? ad.clicks / ad.impressions : null,
    }));

    // Normalize each metric to 0-1 range across the cohort
    const roasValues = withMetrics.map(a => a.roas).filter((v): v is number => v !== null);
    const cpaValues = withMetrics.map(a => a.cpa).filter((v): v is number => v !== null);
    const ctrValues = withMetrics.map(a => a.ctr).filter((v): v is number => v !== null);

    const roasRange = this.getRange(roasValues);
    const cpaRange = this.getRange(cpaValues);
    const ctrRange = this.getRange(ctrValues);

    return withMetrics.map(ad => {
      const confidence = this.computeConfidence(ad.impressions, ad.clicks, ad.conversions);

      // Normalized metric scores (0-1)
      const roasScore = ad.roas !== null ? this.normalize(ad.roas, roasRange) : 0.5;
      const cpaScore = ad.cpa !== null ? 1 - this.normalize(ad.cpa, cpaRange) : 0.5; // Lower CPA is better
      const ctrScore = ad.ctr !== null ? this.normalize(ad.ctr, ctrRange) : 0.5;

      // Recency bonus: newer ads (fewer days active) get slight boost
      const recencyScore = Math.max(0, 1 - ad.daysActive / 30);

      // Weighted composite score
      const compositeScore =
        this.weights.roas * roasScore +
        this.weights.cpa * cpaScore +
        this.weights.ctr * ctrScore +
        this.weights.recency * recencyScore;

      // Thompson Sampling: sample from Beta distribution
      // Alpha = conversions + prior, Beta = non-conversions + prior
      const thompsonSample = this.betaSample(
        ad.conversions + OPTIMIZATION_DEFAULTS.thompsonSamplingPriorAlpha,
        Math.max(1, ad.clicks - ad.conversions) + OPTIMIZATION_DEFAULTS.thompsonSamplingPriorBeta,
      );

      // Final score blends composite with Thompson sample based on confidence
      // Low confidence → more Thompson (exploration)
      // High confidence → more composite (exploitation)
      const finalScore = confidence * compositeScore + (1 - confidence) * thompsonSample;

      return {
        adId: ad.adId,
        adSetId: ad.adSetId,
        compositeScore: finalScore,
        thompsonSample,
        roas: ad.roas,
        cpa: ad.cpa,
        ctr: ad.ctr,
        confidence,
        metrics: ad,
      };
    }).sort((a, b) => b.compositeScore - a.compositeScore);
  }

  /**
   * Beta distribution sampling using the Jöhnk algorithm.
   * This is the core of Thompson Sampling - it naturally handles
   * the exploration/exploitation tradeoff.
   */
  private betaSample(alpha: number, beta: number): number {
    // Use the inverse CDF method for simple cases
    if (alpha <= 0) alpha = 0.01;
    if (beta <= 0) beta = 0.01;

    // Jöhnk's algorithm for Beta(alpha, beta)
    if (alpha < 1 && beta < 1) {
      while (true) {
        const u = Math.random();
        const v = Math.random();
        const x = Math.pow(u, 1 / alpha);
        const y = Math.pow(v, 1 / beta);
        if (x + y <= 1) {
          return x / (x + y);
        }
      }
    }

    // For alpha >= 1 or beta >= 1, use gamma sampling
    const x = this.gammaSample(alpha);
    const y = this.gammaSample(beta);
    return x / (x + y);
  }

  /**
   * Gamma distribution sampling using Marsaglia and Tsang's method.
   */
  private gammaSample(shape: number): number {
    if (shape < 1) {
      return this.gammaSample(shape + 1) * Math.pow(Math.random(), 1 / shape);
    }

    const d = shape - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);

    while (true) {
      let x: number;
      let v: number;

      do {
        x = this.normalSample();
        v = 1 + c * x;
      } while (v <= 0);

      v = v * v * v;
      const u = Math.random();

      if (u < 1 - 0.0331 * (x * x) * (x * x)) return d * v;
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }

  private normalSample(): number {
    // Box-Muller transform
    const u1 = Math.random();
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  private computeConfidence(impressions: number, clicks: number, conversions: number): number {
    // Confidence grows with data, asymptotically approaches 1
    const dataPoints = impressions + clicks * 5 + conversions * 20;
    const minData = OPTIMIZATION_DEFAULTS.minImpressionsForScoring;
    return Math.min(1, dataPoints / (minData * 3));
  }

  private normalize(value: number, range: { min: number; max: number }): number {
    if (range.max === range.min) return 0.5;
    return (value - range.min) / (range.max - range.min);
  }

  private getRange(values: number[]): { min: number; max: number } {
    if (values.length === 0) return { min: 0, max: 1 };
    return { min: Math.min(...values), max: Math.max(...values) };
  }
}
