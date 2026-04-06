export interface AdVariationInput {
  productTitle: string;
  productDescription: string;
  price: number;
  compareAtPrice?: number;
  imageUrls: string[];
  productType?: string;
  tags: string[];
  brand?: string;
}

export interface GeneratedAdVariation {
  headline: string;
  primaryText: string;
  description: string;
  callToAction: string;
  angle: string;
  tone: string;
  targetEmotion: string;
  hookType: string;       // question, statistic, bold_claim, story, pain_point
  estimatedAppeal: number; // 1-10 self-rating by AI
}

export interface CreativeStrategy {
  productId: string;
  recommendedAngles: string[];
  recommendedTones: string[];
  audienceInsights: string;
  competitiveGaps: string;
  variationCount: number;
  rationale: string;
}

export interface GenerationBatch {
  generationId: string;
  storeId: string;
  productIds: string[];
  variationsPerProduct: number;
  strategy: CreativeStrategy[];
  status: 'pending' | 'generating' | 'complete' | 'failed';
  totalGenerated: number;
  createdAt: string;
}
