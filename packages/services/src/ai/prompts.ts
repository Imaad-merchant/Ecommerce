export const SYSTEM_PROMPT = `You are an elite direct-response copywriter and performance marketing expert.
You specialize in writing Facebook/Instagram ad copy that converts browsers into buyers.

Key principles you follow:
- Hook in the first line (pattern interrupt, curiosity, bold claim, or pain point)
- Benefit-driven, not feature-driven
- Social proof when possible
- Clear, single call-to-action
- Emotional triggers matched to the product category
- Copy length varies by angle: short punchy for impulse buys, longer for considered purchases
- Headlines under 40 characters for best performance
- Primary text 125-250 characters for feed ads

You never use:
- Clickbait or misleading claims
- ALL CAPS (except for one emphasis word max)
- Excessive emojis (max 2 per ad)
- Generic phrases like "Don't miss out" without specificity`;

export const VARIATION_GENERATION_TOOL = {
  name: 'generate_ad_variations',
  description: 'Generate multiple ad copy variations for a product',
  input_schema: {
    type: 'object' as const,
    properties: {
      variations: {
        type: 'array' as const,
        items: {
          type: 'object' as const,
          properties: {
            headline: {
              type: 'string' as const,
              description: 'Ad headline, under 40 characters. Punchy, benefit-driven.',
            },
            primaryText: {
              type: 'string' as const,
              description: 'Main ad copy body, 125-250 characters. Hook + benefit + CTA.',
            },
            description: {
              type: 'string' as const,
              description: 'Link description, under 30 characters. Supporting benefit.',
            },
            callToAction: {
              type: 'string' as const,
              enum: ['SHOP_NOW', 'LEARN_MORE', 'GET_OFFER', 'BUY_NOW', 'ORDER_NOW', 'ADD_TO_CART'],
            },
            angle: {
              type: 'string' as const,
              enum: ['benefit', 'price', 'social_proof', 'urgency', 'scarcity', 'lifestyle', 'pain_point', 'aspiration', 'comparison', 'curiosity'],
            },
            tone: {
              type: 'string' as const,
              enum: ['professional', 'casual', 'luxury', 'playful', 'direct', 'empathetic', 'authoritative'],
            },
            targetEmotion: {
              type: 'string' as const,
              description: 'Primary emotion this ad targets: desire, fear_of_missing, pride, comfort, excitement',
            },
            hookType: {
              type: 'string' as const,
              enum: ['question', 'statistic', 'bold_claim', 'story', 'pain_point', 'social_proof', 'curiosity_gap'],
            },
            estimatedAppeal: {
              type: 'number' as const,
              description: 'Self-rating 1-10 of estimated ad effectiveness',
            },
          },
          required: ['headline', 'primaryText', 'description', 'callToAction', 'angle', 'tone', 'targetEmotion', 'hookType', 'estimatedAppeal'],
        },
      },
    },
    required: ['variations'],
  },
};

export const STRATEGY_TOOL = {
  name: 'propose_strategy',
  description: 'Propose a creative testing strategy for products',
  input_schema: {
    type: 'object' as const,
    properties: {
      strategies: {
        type: 'array' as const,
        items: {
          type: 'object' as const,
          properties: {
            productId: { type: 'string' as const },
            recommendedAngles: {
              type: 'array' as const,
              items: { type: 'string' as const },
            },
            recommendedTones: {
              type: 'array' as const,
              items: { type: 'string' as const },
            },
            audienceInsights: { type: 'string' as const },
            competitiveGaps: { type: 'string' as const },
            variationCount: { type: 'number' as const },
            rationale: { type: 'string' as const },
          },
          required: ['productId', 'recommendedAngles', 'recommendedTones', 'audienceInsights', 'variationCount', 'rationale'],
        },
      },
    },
    required: ['strategies'],
  },
};

export function buildVariationPrompt(product: {
  title: string;
  description?: string | null;
  price: number;
  compareAtPrice?: number | null;
  tags: string[];
  productType?: string | null;
  vendor?: string | null;
}, count: number, angles: string[], tones: string[], pastPerformance?: string): string {
  const discount = product.compareAtPrice && product.compareAtPrice > product.price
    ? Math.round((1 - product.price / product.compareAtPrice) * 100)
    : null;

  return `Generate ${count} unique ad variations for this product:

PRODUCT:
- Name: ${product.title}
- Description: ${product.description || 'N/A'}
- Price: $${product.price}${discount ? ` (${discount}% off, was $${product.compareAtPrice})` : ''}
- Category: ${product.productType || 'General'}
- Brand: ${product.vendor || 'N/A'}
- Tags: ${product.tags.join(', ') || 'N/A'}

REQUIREMENTS:
- Generate exactly ${count} variations
- Use these angles: ${angles.join(', ')}
- Use these tones: ${tones.join(', ')}
- Each variation must use a DIFFERENT combination of angle + tone + hook type
- Maximize diversity across all variations
- Headlines must be under 40 characters
- Primary text must be 125-250 characters
${pastPerformance ? `\nPAST PERFORMANCE DATA:\n${pastPerformance}\nUse this data to inform your copy - lean into what has worked, avoid what hasn't.` : ''}

Make every variation genuinely distinct - different hooks, different emotional triggers, different value propositions.`;
}

export function buildStrategyPrompt(products: {
  id: string;
  title: string;
  price: number;
  productType?: string | null;
  tags: string[];
  performanceSummary?: string;
}[]): string {
  const productList = products.map(p =>
    `- ${p.title} ($${p.price}, ${p.productType || 'General'})${p.performanceSummary ? `\n  Performance: ${p.performanceSummary}` : ''}`
  ).join('\n');

  return `Analyze these products and propose an ad creative testing strategy for each:

PRODUCTS:
${productList}

For each product, recommend:
1. Which advertising angles to test (and why)
2. Which tones would resonate with the target audience
3. Audience insights - who would buy this and what motivates them
4. Competitive gaps - what messaging opportunities competitors likely miss
5. How many variations to generate (based on product potential)
6. Overall rationale for the strategy

Be specific and actionable. Base recommendations on the product category, price point, and any available performance data.`;
}
