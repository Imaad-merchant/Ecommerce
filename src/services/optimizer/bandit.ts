/**
 * Thompson Sampling Multi-Armed Bandit for ad budget allocation
 * Tasks 42-55
 */

import { prisma } from '@/lib/db';
import { Prisma } from '@prisma/client';

// ── Types ───────────────────────────────────────────────────

interface VariantState {
  id: string;
  productId: string;
  headline: string;
  alpha: number;
  beta: number;
  impressions: number;
  clicks: number;
  conversions: number;
  spend: number;
  revenue: number;
  consecutiveLowROAS: number;
  isWinner: boolean;
  status: string;
  budgetShare: number | null;
}

interface AllocationResult {
  variantId: string;
  budgetShare: number;
  sample: number;
  roas: number;
  action: 'maintain' | 'increase' | 'decrease' | 'pause' | 'winner' | 'explore';
  reason: string;
}

interface CycleResult {
  allocations: AllocationResult[];
  decisions: string[];
  pausedCount: number;
  winnerDeclared: boolean;
}

// ── Gamma Distribution (Marsaglia & Tsang Method) ───────────

/**
 * Generate a sample from Gamma(shape, 1) distribution using
 * Marsaglia & Tsang's method (2000).
 * For shape >= 1: direct method
 * For shape < 1: use Gamma(shape+1, 1) * U^(1/shape) transformation
 */
function gammaRandom(shape: number): number {
  if (shape <= 0) throw new Error('Gamma shape must be positive');

  if (shape < 1) {
    // For shape < 1, use: Gamma(a) = Gamma(a+1) * U^(1/a)
    const u = Math.random();
    return gammaRandom(shape + 1) * Math.pow(u, 1 / shape);
  }

  // Marsaglia & Tsang method for shape >= 1
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);

  while (true) {
    let x: number;
    let v: number;

    do {
      x = normalRandom();
      v = 1 + c * x;
    } while (v <= 0);

    v = v * v * v;
    const u = Math.random();

    // Squeeze test
    if (u < 1 - 0.0331 * (x * x) * (x * x)) {
      return d * v;
    }

    // Full test
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
      return d * v;
    }
  }
}

/**
 * Box-Muller transform for standard normal random variable
 */
function normalRandom(): number {
  const u1 = Math.random();
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Sample from Beta(alpha, beta) distribution using gamma distribution
 * Beta(a,b) = Gamma(a,1) / (Gamma(a,1) + Gamma(b,1))
 */
function betaRandom(alpha: number, beta: number): number {
  if (alpha <= 0 || beta <= 0) {
    throw new Error('Beta distribution parameters must be positive');
  }

  const x = gammaRandom(alpha);
  const y = gammaRandom(beta);

  if (x + y === 0) return 0.5; // Edge case

  return x / (x + y);
}

// ── Chi-Square Test (Task 55) ───────────────────────────────

/**
 * Chi-square test for statistical significance between two variants.
 * Returns p-value approximation.
 */
export function chiSquareTest(
  variantA: { impressions: number; conversions: number },
  variantB: { impressions: number; conversions: number }
): { chiSquare: number; pValue: number; significant: boolean } {
  const a = variantA.conversions;
  const b = variantA.impressions - variantA.conversions;
  const c = variantB.conversions;
  const d = variantB.impressions - variantB.conversions;

  const n = a + b + c + d;
  if (n === 0) return { chiSquare: 0, pValue: 1, significant: false };

  // Expected values
  const rowA = a + b;
  const rowB = c + d;
  const colA = a + c;
  const colB = b + d;

  const eA = (rowA * colA) / n;
  const eB = (rowA * colB) / n;
  const eC = (rowB * colA) / n;
  const eD = (rowB * colB) / n;

  if (eA === 0 || eB === 0 || eC === 0 || eD === 0) {
    return { chiSquare: 0, pValue: 1, significant: false };
  }

  const chiSquare =
    Math.pow(a - eA, 2) / eA +
    Math.pow(b - eB, 2) / eB +
    Math.pow(c - eC, 2) / eC +
    Math.pow(d - eD, 2) / eD;

  // Approximate p-value for 1 degree of freedom using Wilson-Hilferty
  const pValue = approximateChiSquarePValue(chiSquare, 1);

  return {
    chiSquare: Math.round(chiSquare * 1000) / 1000,
    pValue: Math.round(pValue * 10000) / 10000,
    significant: pValue < 0.05,
  };
}

/**
 * Approximate p-value for chi-square distribution.
 * Uses series expansion for small degrees of freedom.
 */
function approximateChiSquarePValue(x: number, df: number): number {
  if (x <= 0) return 1;

  // For df=1, use normal approximation: P(chi2 > x) = 2 * (1 - Phi(sqrt(x)))
  if (df === 1) {
    const z = Math.sqrt(x);
    return 2 * (1 - normalCDF(z));
  }

  // Wilson-Hilferty approximation for general df
  const m = x / df;
  const z = (Math.pow(m, 1 / 3) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df));
  return 1 - normalCDF(z);
}

/**
 * Standard normal CDF approximation (Abramowitz & Stegun)
 */
function normalCDF(z: number): number {
  if (z < -8) return 0;
  if (z > 8) return 1;

  const isNeg = z < 0;
  if (isNeg) z = -z;

  const p = 0.2316419;
  const b1 = 0.319381530;
  const b2 = -0.356563782;
  const b3 = 1.781477937;
  const b4 = -1.821255978;
  const b5 = 1.330274429;

  const t = 1 / (1 + p * z);
  const pdf = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  const cdf = 1 - pdf * (b1 * t + b2 * t * t + b3 * Math.pow(t, 3) + b4 * Math.pow(t, 4) + b5 * Math.pow(t, 5));

  return isNeg ? 1 - cdf : cdf;
}

// ── Thompson Sampling Bandit ────────────────────────────────

export class ThompsonSamplingBandit {
  /**
   * Run a full allocation cycle for a workspace.
   * Tasks 42-55 implementation.
   */
  async runAllocationCycle(workspaceId: string): Promise<CycleResult> {
    // Load budget config
    const budgetConfig = await prisma.budgetConfig.findUnique({
      where: { workspaceId },
    });

    const config = {
      maxVariantPct: budgetConfig?.maxVariantBudgetPct ?? 0.6,
      minVariantPct: budgetConfig?.minVariantBudgetPct ?? 0.05,
      minImpressions: budgetConfig?.minImpressionsForBandit ?? 50,
      winnerROAS: budgetConfig?.winnerThresholdROAS ?? 3.5,
      killROAS: budgetConfig?.killThresholdROAS ?? 0.5,
      killAfterCycles: budgetConfig?.killAfterCycles ?? 3,
    };

    // 1. Pull latest metrics for all active variants
    const variants = await prisma.adVariant.findMany({
      where: {
        workspaceId,
        status: { in: ['ACTIVE', 'WINNER'] },
      },
      select: {
        id: true,
        productId: true,
        headline: true,
        alphaParam: true,
        betaParam: true,
        impressions: true,
        clicks: true,
        conversions: true,
        spend: true,
        revenue: true,
        consecutiveLowROAS: true,
        isWinner: true,
        status: true,
        budgetShare: true,
      },
    });

    if (variants.length === 0) {
      return { allocations: [], decisions: [], pausedCount: 0, winnerDeclared: false };
    }

    const variantStates: VariantState[] = variants.map((v) => ({
      id: v.id,
      productId: v.productId,
      headline: v.headline,
      alpha: v.alphaParam,
      beta: v.betaParam,
      impressions: v.impressions,
      clicks: v.clicks,
      conversions: v.conversions,
      spend: Number(v.spend),
      revenue: Number(v.revenue),
      consecutiveLowROAS: v.consecutiveLowROAS,
      isWinner: v.isWinner,
      status: v.status,
      budgetShare: v.budgetShare,
    }));

    // 2. Update alpha/beta from latest MetricSnapshot
    await this.updateBetaParams(variantStates);

    // 3. Run allocation
    const allocations: AllocationResult[] = [];
    const decisions: string[] = [];
    let pausedCount = 0;
    let winnerDeclared = false;

    // Identify variants to pause (ROAS < kill threshold for N cycles)
    const activeVariants: VariantState[] = [];

    for (const variant of variantStates) {
      const roas = variant.spend > 0 ? variant.revenue / variant.spend : 0;

      // Task 49: Auto-pause if ROAS < 0.5 for 3 consecutive cycles
      if (roas < config.killROAS && variant.impressions >= config.minImpressions) {
        const newConsecutive = variant.consecutiveLowROAS + 1;

        if (newConsecutive >= config.killAfterCycles) {
          // Kill this variant
          await prisma.adVariant.update({
            where: { id: variant.id },
            data: {
              status: 'KILLED',
              consecutiveLowROAS: newConsecutive,
              budgetShare: 0,
            },
          });

          const bestVariant = variantStates
            .filter((v) => v.id !== variant.id && v.spend > 0)
            .sort((a, b) => (b.revenue / b.spend) - (a.revenue / a.spend))[0];

          const reason = `Paused ${variant.headline.slice(0, 20)}... — ROAS ${roas.toFixed(1)}x for ${newConsecutive} cycles${bestVariant ? `, reallocated $${Math.round(variant.spend / 30)}/day to ${bestVariant.headline.slice(0, 20)}... (ROAS ${(bestVariant.revenue / bestVariant.spend).toFixed(1)}x)` : ''}`;

          await prisma.agentDecision.create({
            data: {
              workspaceId,
              decisionType: 'VARIANT_KILLED',
              severity: 'WARNING',
              entityType: 'AdVariant',
              entityId: variant.id,
              reason,
              detailsJson: {
                roas,
                consecutiveLowROAS: newConsecutive,
                spend: variant.spend,
                revenue: variant.revenue,
              },
              previousState: {
                budgetShare: variant.budgetShare,
                status: variant.status,
              },
            },
          });

          decisions.push(reason);
          pausedCount++;

          allocations.push({
            variantId: variant.id,
            budgetShare: 0,
            sample: 0,
            roas,
            action: 'pause',
            reason,
          });

          continue;
        } else {
          await prisma.adVariant.update({
            where: { id: variant.id },
            data: { consecutiveLowROAS: newConsecutive },
          });
        }
      } else if (variant.impressions >= config.minImpressions) {
        // Reset consecutive counter if ROAS recovered
        if (variant.consecutiveLowROAS > 0) {
          await prisma.adVariant.update({
            where: { id: variant.id },
            data: { consecutiveLowROAS: 0 },
          });
        }
      }

      activeVariants.push(variant);
    }

    if (activeVariants.length === 0) {
      return { allocations, decisions, pausedCount, winnerDeclared };
    }

    // 4. Sample from each variant's posterior
    const samples: Array<{ id: string; sample: number }> = [];

    for (const variant of activeVariants) {
      // Task 54: Skip bandit for variants below minImpressions threshold
      if (variant.impressions < config.minImpressions) {
        samples.push({
          id: variant.id,
          sample: 0.5, // Equal exploration weight
        });
        continue;
      }

      const sample = betaRandom(variant.alpha, variant.beta);
      samples.push({ id: variant.id, sample });
    }

    // 5. Normalize to budget shares (sum = 1.0)
    const totalSample = samples.reduce((sum, s) => sum + s.sample, 0);
    let normalizedShares = samples.map((s) => ({
      ...s,
      share: totalSample > 0 ? s.sample / totalSample : 1 / samples.length,
    }));

    // 6. Apply constraints: no variant > 60% or < 5%
    normalizedShares = this.applyConstraints(
      normalizedShares,
      config.maxVariantPct,
      config.minVariantPct
    );

    // 7. Check for winners (Task 50)
    for (const variant of activeVariants) {
      const roas = variant.spend > 0 ? variant.revenue / variant.spend : 0;

      if (roas >= config.winnerROAS && variant.impressions >= config.minImpressions * 10 && !variant.isWinner) {
        // Check statistical significance against second-best
        const otherVariants = activeVariants.filter((v) => v.id !== variant.id);
        const bestOther = otherVariants.sort(
          (a, b) => (b.spend > 0 ? b.revenue / b.spend : 0) - (a.spend > 0 ? a.revenue / a.spend : 0)
        )[0];

        let isSignificant = false;
        if (bestOther) {
          const test = chiSquareTest(
            { impressions: variant.impressions, conversions: variant.conversions },
            { impressions: bestOther.impressions, conversions: bestOther.conversions }
          );
          isSignificant = test.significant;
        }

        if (isSignificant || !bestOther) {
          // Declare winner — scale to 50%
          await prisma.adVariant.update({
            where: { id: variant.id },
            data: {
              isWinner: true,
              status: 'WINNER',
              budgetShare: 0.5,
            },
          });

          const reason = `Winner declared: ${variant.headline.slice(0, 25)}... — ROAS ${roas.toFixed(1)}x, statistically significant. Scaling to 50% budget.`;

          await prisma.agentDecision.create({
            data: {
              workspaceId,
              decisionType: 'VARIANT_WINNER',
              severity: 'INFO',
              entityType: 'AdVariant',
              entityId: variant.id,
              reason,
              detailsJson: {
                roas,
                impressions: variant.impressions,
                conversions: variant.conversions,
                spend: variant.spend,
                revenue: variant.revenue,
              },
            },
          });

          decisions.push(reason);
          winnerDeclared = true;

          // Adjust shares: winner gets 50%, rest split remaining 50%
          const winnerIndex = normalizedShares.findIndex((s) => s.id === variant.id);
          if (winnerIndex >= 0) {
            normalizedShares[winnerIndex].share = 0.5;
            const remaining = normalizedShares.filter((_, i) => i !== winnerIndex);
            const remainingTotal = remaining.reduce((sum, s) => sum + s.share, 0);
            for (const r of remaining) {
              r.share = remainingTotal > 0 ? (r.share / remainingTotal) * 0.5 : 0.5 / remaining.length;
            }
          }
        }
      }
    }

    // 8. Store allocation results
    for (const share of normalizedShares) {
      const variant = activeVariants.find((v) => v.id === share.id)!;
      const roas = variant.spend > 0 ? variant.revenue / variant.spend : 0;
      const oldShare = variant.budgetShare ?? (1 / activeVariants.length);
      const shareDelta = share.share - oldShare;

      let action: AllocationResult['action'] = 'maintain';
      if (Math.abs(shareDelta) < 0.02) action = 'maintain';
      else if (shareDelta > 0) action = 'increase';
      else action = 'decrease';

      if (variant.impressions < config.minImpressions) {
        action = 'explore';
      }

      await prisma.adVariant.update({
        where: { id: share.id },
        data: {
          budgetShare: share.share,
          alphaParam: variant.alpha,
          betaParam: variant.beta,
        },
      });

      const reason = `${variant.headline.slice(0, 25)}...: ${(share.share * 100).toFixed(1)}% budget (was ${(oldShare * 100).toFixed(1)}%) — ROAS ${roas.toFixed(1)}x, ${variant.impressions} imp, ${variant.conversions} conv`;

      allocations.push({
        variantId: variant.id,
        budgetShare: share.share,
        sample: share.sample,
        roas,
        action,
        reason,
      });
    }

    // 9. Write AgentDecision for the reallocation
    if (allocations.length > 0) {
      const reason = allocations
        .map((a) => `${a.reason}`)
        .join('\n');

      await prisma.agentDecision.create({
        data: {
          workspaceId,
          decisionType: 'BUDGET_REALLOCATED',
          severity: 'INFO',
          entityType: 'Workspace',
          entityId: workspaceId,
          reason: `Budget reallocation across ${allocations.length} variants:\n${reason}`,
          detailsJson: {
            allocations: allocations.map((a) => ({
              variantId: a.variantId,
              budgetShare: a.budgetShare,
              roas: a.roas,
              action: a.action,
            })),
          },
        },
      });
    }

    return { allocations, decisions, pausedCount, winnerDeclared };
  }

  // ── Update Beta Distribution Parameters ───────────────────

  private async updateBetaParams(variants: VariantState[]): Promise<void> {
    for (const variant of variants) {
      // Pull latest snapshot aggregates
      const ads = await prisma.ad.findMany({
        where: { variantId: variant.id },
        select: { id: true },
      });

      if (ads.length === 0) continue;

      const recentMetrics = await prisma.metricSnapshot.aggregate({
        where: {
          adId: { in: ads.map((a) => a.id) },
          date: { gte: new Date(Date.now() - 7 * 86400000) }, // Last 7 days
        },
        _sum: {
          clicks: true,
          impressions: true,
          conversions: true,
        },
      });

      const recentClicks = recentMetrics._sum.clicks ?? 0;
      const recentImpressions = recentMetrics._sum.impressions ?? 0;
      const nonClicks = recentImpressions - recentClicks;

      // Update alpha (successes) and beta (failures)
      // Using conversions as successes for ROAS optimization
      const recentConversions = recentMetrics._sum.conversions ?? 0;
      const nonConversions = recentImpressions - recentConversions;

      variant.alpha = 1 + recentConversions; // Prior of 1
      variant.beta = 1 + Math.max(0, nonConversions);
    }
  }

  // ── Apply Budget Constraints ──────────────────────────────

  private applyConstraints(
    shares: Array<{ id: string; sample: number; share: number }>,
    maxPct: number,
    minPct: number
  ): Array<{ id: string; sample: number; share: number }> {
    if (shares.length === 0) return shares;

    // Iterative constraint application
    let converged = false;
    let iterations = 0;
    const maxIterations = 20;

    while (!converged && iterations < maxIterations) {
      converged = true;
      iterations++;

      let excess = 0;
      let deficitCount = 0;

      for (const share of shares) {
        if (share.share > maxPct) {
          excess += share.share - maxPct;
          share.share = maxPct;
          converged = false;
        } else if (share.share < minPct) {
          excess -= minPct - share.share;
          share.share = minPct;
          converged = false;
        } else {
          deficitCount++;
        }
      }

      // Redistribute excess to unconstrained variants
      if (excess !== 0 && deficitCount > 0) {
        const unconstrained = shares.filter(
          (s) => s.share > minPct && s.share < maxPct
        );
        if (unconstrained.length > 0) {
          const each = excess / unconstrained.length;
          for (const s of unconstrained) {
            s.share += each;
          }
        }
      }

      // Normalize to sum = 1.0
      const total = shares.reduce((sum, s) => sum + s.share, 0);
      if (Math.abs(total - 1) > 0.001) {
        for (const s of shares) {
          s.share /= total;
        }
      }
    }

    return shares;
  }
}
