/**
 * AI Copy Generator - Ad copy variants with 8 psychological angles
 * Tasks 33-41
 */

import { prisma } from '@/lib/db';
import { getAIClient } from './client';
import type { CopyAngle, Product } from '@prisma/client';

// ── Types ───────────────────────────────────────────────────

interface GeneratedVariant {
  headline: string;
  primaryText: string;
  description: string;
  callToAction: string;
  hookType: string;
}

interface GeneratedVariants {
  variants: GeneratedVariant[];
}

interface CreativeBrief {
  concept: string;
  visualDirection: string;
  colorPalette: string[];
  imageElements: string[];
  mood: string;
  targetEmotion: string;
  compositionNotes: string;
  referenceStyle: string;
}

interface HeadlineVariations {
  headlines: Array<{
    headline: string;
    rationale: string;
  }>;
}

interface ProductContext {
  title: string;
  description: string | null;
  price: string;
  compareAtPrice?: string | null;
  tags: string[];
  productType: string | null;
}

// ── Prompt Templates per CopyAngle ──────────────────────────

const ANGLE_PROMPTS: Record<CopyAngle, string> = {
  PAIN_POINT: `You are writing Facebook/Instagram ad copy using the PAIN POINT angle.
This approach identifies a specific frustration, problem, or daily struggle the target audience faces, then positions the product as the clear solution.

Structure:
- Hook: Open with a vivid, relatable description of the pain (e.g. "Tired of X?" or "Still dealing with X?")
- Agitate: Briefly intensify the problem — what happens if they don't solve it?
- Solve: Introduce the product as the answer
- CTA: Clear action step

Tone: Empathetic but confident. Show you understand their struggle.`,

  SOCIAL_PROOF: `You are writing Facebook/Instagram ad copy using the SOCIAL PROOF angle.
This approach leverages the behavior and opinions of others to build trust and reduce purchase anxiety.

Structure:
- Hook: Lead with a credibility signal (review count, testimonial quote, "Join X+ customers")
- Evidence: Specific social proof data points or customer outcomes
- Product: What makes this product earn such praise
- CTA: Join the crowd / See why people love it

Tone: Trustworthy, community-driven. Use specific numbers when possible.`,

  FOMO: `You are writing Facebook/Instagram ad copy using the FOMO (Fear of Missing Out) angle.
This approach creates urgency through scarcity, exclusivity, or time-limited opportunities.

Structure:
- Hook: Scarcity signal ("Only X left", "Selling fast", "Limited drop")
- Exclusivity: Why this opportunity is special or rare
- Stakes: What they'll miss if they don't act now
- CTA: Urgent action ("Grab yours before it's gone")

Tone: Urgent but authentic — never fake scarcity. Excitement-driven.`,

  URGENCY: `You are writing Facebook/Instagram ad copy using the URGENCY angle.
This approach focuses on time-sensitivity and the cost of delay, distinct from FOMO by emphasizing the time element.

Structure:
- Hook: Time-bound trigger ("Today only", "Ends at midnight", "Last chance")
- Value: What they get if they act now (discount, bonus, early access)
- Consequence: What happens if they wait (price goes up, offer expires)
- CTA: Time-pressured action ("Order now — offer ends tonight")

Tone: Direct, action-oriented. Create legitimate time pressure.`,

  BENEFIT_LED: `You are writing Facebook/Instagram ad copy using the BENEFIT-LED angle.
This approach leads with the transformation or outcome the customer will experience, not the product features.

Structure:
- Hook: Desired outcome or transformation ("Wake up with glowing skin", "Finally sleep through the night")
- Benefits: 2-3 specific lifestyle improvements
- Product: Brief mention of how the product delivers these benefits
- CTA: Start your transformation

Tone: Aspirational, positive, outcome-focused. Paint a picture of the after state.`,

  CURIOSITY_GAP: `You are writing Facebook/Instagram ad copy using the CURIOSITY GAP angle.
This approach creates an information gap that compels the reader to click to satisfy their curiosity.

Structure:
- Hook: Intriguing statement or question that creates an open loop ("The one thing dermatologists won't tell you")
- Tease: Hint at a surprising or counterintuitive insight
- Partial reveal: Give just enough to increase curiosity without satisfying it
- CTA: Click to discover / Learn the secret

Tone: Intriguing, slightly mysterious. Create genuine curiosity, not clickbait.`,

  AUTHORITY: `You are writing Facebook/Instagram ad copy using the AUTHORITY angle.
This approach leverages expert endorsements, certifications, scientific backing, or industry recognition.

Structure:
- Hook: Authority signal ("Doctor-recommended", "Award-winning", "As seen in [publication]")
- Credentials: Specific expertise or recognition that builds credibility
- Product: How the product meets expert standards
- CTA: Trust the experts / Try what professionals recommend

Tone: Professional, credible, authoritative. Back claims with specifics.`,

  TRANSFORMATION: `You are writing Facebook/Instagram ad copy using the TRANSFORMATION angle.
This approach shows a dramatic before/after journey, emphasizing the change the customer will experience.

Structure:
- Hook: Relatable "before" state that the audience identifies with
- Journey: Brief description of the transformation process
- After: Vivid description of the improved state / outcome
- CTA: Start your transformation today

Tone: Inspirational, story-driven. Make the transformation feel achievable and real.`,
};

// ── Tool Schema for Structured Output ───────────────────────

const VARIANT_SCHEMA = {
  name: 'generate_ad_variants',
  description: 'Generate Facebook/Instagram ad copy variants for an e-commerce product',
  input_schema: {
    type: 'object' as const,
    properties: {
      variants: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            headline: {
              type: 'string',
              description: 'Short headline, max 40 characters. Punchy and attention-grabbing.',
            },
            primaryText: {
              type: 'string',
              description: 'Main ad body text, 80-200 characters. The core persuasion copy.',
            },
            description: {
              type: 'string',
              description: 'Link description, max 30 characters. Supporting detail.',
            },
            callToAction: {
              type: 'string',
              enum: ['SHOP_NOW', 'LEARN_MORE', 'BUY_NOW', 'GET_OFFER', 'ORDER_NOW', 'SIGN_UP'],
              description: 'Call to action button type',
            },
            hookType: {
              type: 'string',
              description: 'Brief label for the hook approach used (e.g. "question", "statistic", "story", "bold_claim")',
            },
          },
          required: ['headline', 'primaryText', 'description', 'callToAction', 'hookType'],
        },
        description: 'Array of ad copy variants',
      },
    },
    required: ['variants'],
  },
};

const BRIEF_SCHEMA = {
  name: 'generate_creative_brief',
  description: 'Generate an AI creative brief for ad imagery',
  input_schema: {
    type: 'object' as const,
    properties: {
      concept: { type: 'string', description: 'One-line concept for the image' },
      visualDirection: { type: 'string', description: 'Detailed visual direction for the image' },
      colorPalette: { type: 'array', items: { type: 'string' }, description: 'Suggested colors (hex or names)' },
      imageElements: { type: 'array', items: { type: 'string' }, description: 'Key elements to include in the image' },
      mood: { type: 'string', description: 'Overall mood/atmosphere' },
      targetEmotion: { type: 'string', description: 'Primary emotion to evoke in viewer' },
      compositionNotes: { type: 'string', description: 'Layout and composition guidance' },
      referenceStyle: { type: 'string', description: 'Visual style reference (e.g. "minimalist product shot", "lifestyle UGC")' },
    },
    required: ['concept', 'visualDirection', 'colorPalette', 'imageElements', 'mood', 'targetEmotion', 'compositionNotes', 'referenceStyle'],
  },
};

const HEADLINE_SCHEMA = {
  name: 'generate_headlines',
  description: 'Generate A/B headline variations for an ad body',
  input_schema: {
    type: 'object' as const,
    properties: {
      headlines: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            headline: { type: 'string', description: 'Headline text, max 40 chars' },
            rationale: { type: 'string', description: 'Why this headline should perform well' },
          },
          required: ['headline', 'rationale'],
        },
      },
    },
    required: ['headlines'],
  },
};

// ── Core Generation Function ────────────────────────────────

export async function generateVariants(
  product: ProductContext,
  count: number = 4,
  angles: CopyAngle[] = ['PAIN_POINT', 'SOCIAL_PROOF', 'FOMO', 'URGENCY', 'BENEFIT_LED', 'CURIOSITY_GAP', 'AUTHORITY', 'TRANSFORMATION'],
  demographic?: string
): Promise<GeneratedVariant[]> {
  const ai = getAIClient();
  const allVariants: GeneratedVariant[] = [];

  for (const angle of angles) {
    const anglePrompt = ANGLE_PROMPTS[angle];
    const demographicContext = demographic
      ? `\nTarget demographic: ${demographic}. Tailor language, references, and tone to resonate with this specific audience segment.`
      : '';

    const prompt = `${anglePrompt}

Product Details:
- Name: ${product.title}
- Description: ${product.description ?? 'N/A'}
- Price: $${product.price}${product.compareAtPrice ? ` (was $${product.compareAtPrice})` : ''}
- Tags: ${product.tags.join(', ') || 'N/A'}
- Category: ${product.productType ?? 'N/A'}
${demographicContext}

Generate exactly ${count} unique ad copy variants using the ${angle} angle. Each variant should have a different hook approach. Make them punchy, scroll-stopping, and optimized for conversions on Meta platforms.

Rules:
- Headlines must be under 40 characters
- Primary text should be 80-200 characters
- Descriptions under 30 characters
- Use natural language, avoid ALL CAPS unless for emphasis on ONE word
- Include specific details from the product
- Each variant must use a distinctly different hook approach`;

    const result = await ai.generate<GeneratedVariants>(prompt, VARIANT_SCHEMA, {
      temperature: 0.8,
    });

    allVariants.push(...result.variants);
  }

  return allVariants;
}

// ── Generate and Store Variants for Product ─────────────────

export async function generateAndStoreVariants(
  workspaceId: string,
  productId: string,
  options: {
    angles?: CopyAngle[];
    variantsPerAngle?: number;
    demographic?: string;
  } = {}
): Promise<string[]> {
  const product = await prisma.product.findUniqueOrThrow({
    where: { id: productId },
    select: {
      title: true,
      description: true,
      price: true,
      compareAtPrice: true,
      tags: true,
      productType: true,
    },
  });

  const angles = options.angles ?? [
    'PAIN_POINT', 'SOCIAL_PROOF', 'FOMO', 'URGENCY',
    'BENEFIT_LED', 'CURIOSITY_GAP', 'AUTHORITY', 'TRANSFORMATION',
  ] as CopyAngle[];

  const variantsPerAngle = options.variantsPerAngle ?? 4;
  const generationId = `gen-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const productContext: ProductContext = {
    title: product.title,
    description: product.description,
    price: product.price.toString(),
    compareAtPrice: product.compareAtPrice?.toString(),
    tags: product.tags,
    productType: product.productType,
  };

  const variants = await generateVariants(
    productContext,
    variantsPerAngle,
    angles,
    options.demographic
  );

  // Store in DB
  const createdIds: string[] = [];
  let angleIndex = 0;
  let variantInAngle = 0;

  for (const variant of variants) {
    const currentAngle = angles[angleIndex];

    const created = await prisma.adVariant.create({
      data: {
        workspaceId,
        productId,
        headline: variant.headline,
        primaryText: variant.primaryText,
        description: variant.description,
        callToAction: variant.callToAction,
        angle: currentAngle,
        hookType: variant.hookType,
        targetDemographic: options.demographic,
        generationId,
        status: 'PENDING',
      },
    });

    createdIds.push(created.id);

    variantInAngle++;
    if (variantInAngle >= variantsPerAngle) {
      variantInAngle = 0;
      angleIndex++;
    }
  }

  // Track usage
  const month = new Date().toISOString().slice(0, 7);
  await prisma.usageRecord.upsert({
    where: { workspaceId_month: { workspaceId, month } },
    create: {
      workspaceId,
      month,
      variantsGen: createdIds.length,
      apiCalls: angles.length,
    },
    update: {
      variantsGen: { increment: createdIds.length },
      apiCalls: { increment: angles.length },
    },
  });

  return createdIds;
}

// ── Task 39: Per-Audience Copy Generation ───────────────────

export async function generatePerAudienceCopy(
  workspaceId: string,
  productId: string,
  demographics: string[] // e.g. ["25-34_female", "45-54_male"]
): Promise<Record<string, string[]>> {
  const result: Record<string, string[]> = {};

  for (const demographic of demographics) {
    const variantIds = await generateAndStoreVariants(workspaceId, productId, {
      demographic,
      variantsPerAngle: 2, // 2 per angle per demographic to manage volume
      angles: ['PAIN_POINT', 'BENEFIT_LED', 'SOCIAL_PROOF', 'TRANSFORMATION'],
    });

    result[demographic] = variantIds;
  }

  return result;
}

// ── Task 41: Creative Brief Generation ──────────────────────

export async function generateCreativeBrief(
  product: ProductContext,
  angle: CopyAngle
): Promise<CreativeBrief> {
  const ai = getAIClient();

  const prompt = `Generate a creative brief for a Meta/Facebook ad image for the following product and angle.

Product:
- Name: ${product.title}
- Description: ${product.description ?? 'N/A'}
- Price: $${product.price}
- Category: ${product.productType ?? 'N/A'}
- Tags: ${product.tags.join(', ') || 'N/A'}

Advertising Angle: ${angle}
Angle Context: ${ANGLE_PROMPTS[angle].split('\n')[1]}

Create a detailed creative brief that a designer or AI image generator could use to produce a high-converting ad image. The brief should align with the ${angle} advertising angle and be optimized for Meta ad placements (Feed, Stories, Reels).

Consider:
- Mobile-first design (most views on phones)
- 1:1 or 4:5 aspect ratio
- Text overlay should be minimal (Meta's 20% text rule)
- Product should be clearly visible
- The image should evoke the emotion aligned with the ${angle} angle`;

  return ai.generate<CreativeBrief>(prompt, BRIEF_SCHEMA, {
    temperature: 0.7,
  });
}

// ── Task 38: Headline A/B Variations ────────────────────────

export async function generateHeadlineVariations(
  primaryText: string,
  productTitle: string,
  count: number = 3
): Promise<HeadlineVariations> {
  const ai = getAIClient();

  const prompt = `Given the following Meta/Facebook ad body copy, generate ${count} distinct headline variations for A/B testing.

Ad Body: "${primaryText}"
Product: ${productTitle}

Requirements:
- Each headline must be under 40 characters
- Each headline should use a different psychological approach:
  1. Direct benefit/outcome
  2. Curiosity/question
  3. Social proof/number-driven
- Headlines should complement the body copy, not repeat it
- Optimize for CTR on Meta platforms
- Include your rationale for why each headline should outperform`;

  return ai.generate<HeadlineVariations>(prompt, HEADLINE_SCHEMA, {
    temperature: 0.8,
  });
}

// ── Generate Fresh Variants (for fatigue refresh) ───────────

export async function generateFreshVariants(
  workspaceId: string,
  productId: string,
  currentAngles: CopyAngle[],
  count: number = 3
): Promise<string[]> {
  // Pick angles that differ from the currently fatigued ones
  const allAngles: CopyAngle[] = [
    'PAIN_POINT', 'SOCIAL_PROOF', 'FOMO', 'URGENCY',
    'BENEFIT_LED', 'CURIOSITY_GAP', 'AUTHORITY', 'TRANSFORMATION',
  ];

  const freshAngles = allAngles.filter((a) => !currentAngles.includes(a));
  const selectedAngles = freshAngles.length >= count
    ? freshAngles.slice(0, count)
    : [...freshAngles, ...currentAngles.slice(0, count - freshAngles.length)];

  return generateAndStoreVariants(workspaceId, productId, {
    angles: selectedAngles as CopyAngle[],
    variantsPerAngle: 1,
  });
}
