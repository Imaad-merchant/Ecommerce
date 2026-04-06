/**
 * AI Copy Scorer - Logistic regression CTR predictor
 * Task 37
 */

import { prisma } from '@/lib/db';
import type { CopyAngle } from '@prisma/client';

// ── Types ───────────────────────────────────────────────────

interface FeatureVector {
  wordCount: number;
  charCount: number;
  hasNumber: number; // 0 or 1
  hasQuestion: number;
  hasEmoji: number;
  hasExclamation: number;
  anglePainPoint: number;
  angleSocialProof: number;
  angleFomo: number;
  angleUrgency: number;
  angleBenefitLed: number;
  angleCuriosityGap: number;
  angleAuthority: number;
  angleTransformation: number;
  priceMentioned: number;
  hasDiscount: number;
  sentenceCount: number;
  avgWordLength: number;
}

interface TrainingData {
  features: number[][];
  labels: number[]; // 0 or 1 (above/below median CTR)
}

// ── Sigmoid / Logistic Functions ────────────────────────────

function sigmoid(z: number): number {
  if (z > 500) return 1;
  if (z < -500) return 0;
  return 1 / (1 + Math.exp(-z));
}

function dotProduct(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

// ── Feature Extraction ──────────────────────────────────────

const EMOJI_REGEX = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2702}-\u{27B0}\u{24C2}-\u{1F251}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu;

function extractFeatures(
  text: string,
  headline: string,
  angle: CopyAngle
): FeatureVector {
  const fullText = `${headline} ${text}`;
  const words = fullText.split(/\s+/).filter((w) => w.length > 0);
  const sentences = fullText.split(/[.!?]+/).filter((s) => s.trim().length > 0);

  return {
    wordCount: words.length,
    charCount: fullText.length,
    hasNumber: /\d/.test(fullText) ? 1 : 0,
    hasQuestion: /\?/.test(fullText) ? 1 : 0,
    hasEmoji: EMOJI_REGEX.test(fullText) ? 1 : 0,
    hasExclamation: /!/.test(fullText) ? 1 : 0,
    anglePainPoint: angle === 'PAIN_POINT' ? 1 : 0,
    angleSocialProof: angle === 'SOCIAL_PROOF' ? 1 : 0,
    angleFomo: angle === 'FOMO' ? 1 : 0,
    angleUrgency: angle === 'URGENCY' ? 1 : 0,
    angleBenefitLed: angle === 'BENEFIT_LED' ? 1 : 0,
    angleCuriosityGap: angle === 'CURIOSITY_GAP' ? 1 : 0,
    angleAuthority: angle === 'AUTHORITY' ? 1 : 0,
    angleTransformation: angle === 'TRANSFORMATION' ? 1 : 0,
    priceMentioned: /\$\d/.test(fullText) ? 1 : 0,
    hasDiscount: /\d+%\s*off/i.test(fullText) || /save\s*\$?\d/i.test(fullText) ? 1 : 0,
    sentenceCount: sentences.length,
    avgWordLength:
      words.length > 0
        ? words.reduce((sum, w) => sum + w.length, 0) / words.length
        : 0,
  };
}

function featureVectorToArray(fv: FeatureVector): number[] {
  return [
    fv.wordCount / 50, // normalize
    fv.charCount / 300,
    fv.hasNumber,
    fv.hasQuestion,
    fv.hasEmoji,
    fv.hasExclamation,
    fv.anglePainPoint,
    fv.angleSocialProof,
    fv.angleFomo,
    fv.angleUrgency,
    fv.angleBenefitLed,
    fv.angleCuriosityGap,
    fv.angleAuthority,
    fv.angleTransformation,
    fv.priceMentioned,
    fv.hasDiscount,
    fv.sentenceCount / 5,
    fv.avgWordLength / 10,
  ];
}

// ── Copy Scorer Class ───────────────────────────────────────

export class CopyScorer {
  private weights: number[];
  private bias: number;
  private isTrained: boolean;
  private featureCount: number;

  constructor() {
    this.featureCount = 18; // number of features
    this.weights = new Array(this.featureCount).fill(0);
    this.bias = 0;
    this.isTrained = false;
  }

  // ── Train Logistic Regression ─────────────────────────────

  async trainModel(workspaceId: string): Promise<{
    trained: boolean;
    samples: number;
    accuracy: number;
  }> {
    // Fetch historical variant performance
    const variants = await prisma.adVariant.findMany({
      where: {
        workspaceId,
        status: { in: ['ACTIVE', 'WINNER', 'PAUSED', 'FATIGUED', 'KILLED'] },
        impressions: { gt: 100 }, // Need enough data
      },
      select: {
        headline: true,
        primaryText: true,
        angle: true,
        impressions: true,
        clicks: true,
      },
    });

    if (variants.length < 10) {
      return { trained: false, samples: variants.length, accuracy: 0 };
    }

    // Calculate CTR for each variant
    const ctrs = variants.map((v) =>
      v.impressions > 0 ? v.clicks / v.impressions : 0
    );
    const medianCTR = ctrs.sort((a, b) => a - b)[Math.floor(ctrs.length / 2)];

    // Build training data
    const trainingData: TrainingData = { features: [], labels: [] };

    for (const variant of variants) {
      const ctr = variant.impressions > 0 ? variant.clicks / variant.impressions : 0;
      const features = featureVectorToArray(
        extractFeatures(variant.primaryText, variant.headline, variant.angle)
      );
      trainingData.features.push(features);
      trainingData.labels.push(ctr >= medianCTR ? 1 : 0);
    }

    // Train with gradient descent
    const { weights, bias, accuracy } = this.gradientDescent(
      trainingData,
      {
        learningRate: 0.1,
        epochs: 500,
        regularization: 0.01, // L2 regularization
      }
    );

    this.weights = weights;
    this.bias = bias;
    this.isTrained = true;

    return { trained: true, samples: variants.length, accuracy };
  }

  private gradientDescent(
    data: TrainingData,
    config: { learningRate: number; epochs: number; regularization: number }
  ): { weights: number[]; bias: number; accuracy: number } {
    const n = data.features.length;
    const m = data.features[0].length;
    const weights = new Array(m).fill(0).map(() => (Math.random() - 0.5) * 0.1);
    let bias = 0;

    for (let epoch = 0; epoch < config.epochs; epoch++) {
      const dw = new Array(m).fill(0);
      let db = 0;

      for (let i = 0; i < n; i++) {
        const z = dotProduct(weights, data.features[i]) + bias;
        const prediction = sigmoid(z);
        const error = prediction - data.labels[i];

        for (let j = 0; j < m; j++) {
          dw[j] += error * data.features[i][j];
        }
        db += error;
      }

      // Update weights with L2 regularization
      for (let j = 0; j < m; j++) {
        weights[j] -= config.learningRate * (dw[j] / n + config.regularization * weights[j]);
      }
      bias -= config.learningRate * (db / n);
    }

    // Calculate accuracy
    let correct = 0;
    for (let i = 0; i < n; i++) {
      const z = dotProduct(weights, data.features[i]) + bias;
      const predicted = sigmoid(z) >= 0.5 ? 1 : 0;
      if (predicted === data.labels[i]) correct++;
    }

    return {
      weights,
      bias,
      accuracy: correct / n,
    };
  }

  // ── Score a Single Variant ────────────────────────────────

  scoreVariant(text: string, headline: string, angle: CopyAngle): number {
    const features = featureVectorToArray(
      extractFeatures(text, headline, angle)
    );

    if (!this.isTrained) {
      // Use heuristic scoring if model not trained
      return this.heuristicScore(features, angle);
    }

    const z = dotProduct(this.weights, features) + this.bias;
    return sigmoid(z);
  }

  // ── Heuristic fallback when no training data ─────────────

  private heuristicScore(features: number[], angle: CopyAngle): number {
    let score = 0.5;

    const wordCount = features[0] * 50;
    // Optimal word count: 15-35 words
    if (wordCount >= 15 && wordCount <= 35) score += 0.1;
    else if (wordCount < 10 || wordCount > 50) score -= 0.1;

    // Numbers in copy improve CTR
    if (features[2] === 1) score += 0.05;

    // Questions improve engagement
    if (features[3] === 1) score += 0.05;

    // Emojis have mixed effects
    if (features[4] === 1) score += 0.02;

    // Discount mentions improve conversion
    if (features[15] === 1) score += 0.08;

    // Angle bonuses (based on industry averages)
    const angleScores: Record<CopyAngle, number> = {
      PAIN_POINT: 0.05,
      SOCIAL_PROOF: 0.08,
      FOMO: 0.03,
      URGENCY: 0.04,
      BENEFIT_LED: 0.07,
      CURIOSITY_GAP: 0.06,
      AUTHORITY: 0.04,
      TRANSFORMATION: 0.06,
    };
    score += angleScores[angle] ?? 0;

    return Math.max(0, Math.min(1, score));
  }

  // ── Rank Variants by Predicted CTR ────────────────────────

  rankVariants(
    variants: Array<{
      id: string;
      primaryText: string;
      headline: string;
      angle: CopyAngle;
    }>
  ): Array<{ id: string; predictedCTR: number; rank: number }> {
    const scored = variants.map((v) => ({
      id: v.id,
      predictedCTR: this.scoreVariant(v.primaryText, v.headline, v.angle),
      rank: 0,
    }));

    scored.sort((a, b) => b.predictedCTR - a.predictedCTR);

    return scored.map((v, i) => ({
      ...v,
      rank: i + 1,
    }));
  }

  // ── Score and Store in DB ─────────────────────────────────

  async scoreAndStoreVariants(workspaceId: string): Promise<{
    scored: number;
    modelTrained: boolean;
  }> {
    // Train model first
    const trainResult = await this.trainModel(workspaceId);

    // Get unscored variants
    const variants = await prisma.adVariant.findMany({
      where: {
        workspaceId,
        status: { in: ['PENDING', 'SCORING'] },
      },
      select: {
        id: true,
        headline: true,
        primaryText: true,
        angle: true,
      },
    });

    const ranked = this.rankVariants(variants);

    // Update each variant
    for (const variant of ranked) {
      await prisma.adVariant.update({
        where: { id: variant.id },
        data: {
          predictedCTR: variant.predictedCTR,
          copyScore: variant.predictedCTR,
          status: 'APPROVED',
        },
      });
    }

    return {
      scored: ranked.length,
      modelTrained: trainResult.trained,
    };
  }

  // ── Get Model State ───────────────────────────────────────

  getWeights(): { weights: number[]; bias: number; isTrained: boolean } {
    return {
      weights: [...this.weights],
      bias: this.bias,
      isTrained: this.isTrained,
    };
  }

  // ── Load Previously Trained Weights ───────────────────────

  loadWeights(weights: number[], bias: number): void {
    if (weights.length !== this.featureCount) {
      throw new Error(
        `Expected ${this.featureCount} weights, got ${weights.length}`
      );
    }
    this.weights = [...weights];
    this.bias = bias;
    this.isTrained = true;
  }
}
