import { NextRequest } from 'next/server';
import { z } from 'zod';
import Anthropic from '@anthropic-ai/sdk';
import { prisma } from '@/lib/db';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';
import { randomBytes } from 'crypto';

const GenerateVariantsSchema = z.object({
  productId: z.string().min(1),
  count: z.number().int().min(1).max(20).default(5),
  angles: z.array(z.enum([
    'PAIN_POINT', 'SOCIAL_PROOF', 'FOMO', 'URGENCY',
    'BENEFIT_LED', 'CURIOSITY_GAP', 'AUTHORITY', 'TRANSFORMATION',
  ])).min(1),
  demographics: z.array(z.string()).default([]),
  tone: z.string().optional(),
});

// ── POST /api/variants/generate ────────────────────────────────
// Trigger AI variant generation for a product
export async function POST(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const body = await req.json();
    const parsed = GenerateVariantsSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, { issues: parsed.error.issues });
    }

    const { productId, count, angles, demographics, tone } = parsed.data;
    const workspaceId = session.user.workspaceId;

    // Verify product belongs to workspace
    const product = await prisma.product.findFirst({
      where: { id: productId, workspaceId },
    });

    if (!product) {
      return apiError('Product not found', 404);
    }

    const generationId = randomBytes(12).toString('hex');

    // Build the prompt for Claude
    const anthropic = new Anthropic();
    const prompt = buildVariantPrompt(product, count, angles, demographics, tone);

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    });

    // Parse the response
    const responseText = message.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');

    let generatedVariants: Array<{
      headline: string;
      primaryText: string;
      description: string;
      callToAction: string;
      angle: string;
      targetDemographic: string;
      hookType: string;
      imageBrief: Record<string, unknown>;
    }>;

    try {
      generatedVariants = JSON.parse(responseText);
    } catch {
      // Try to extract JSON from markdown code blocks
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) {
        generatedVariants = JSON.parse(jsonMatch[1]);
      } else {
        return apiError('Failed to parse AI response', 500);
      }
    }

    // Store the generated variants
    const variants = await Promise.all(
      generatedVariants.map(async (v) => {
        return prisma.adVariant.create({
          data: {
            workspaceId,
            productId,
            headline: v.headline,
            primaryText: v.primaryText,
            description: v.description || '',
            callToAction: v.callToAction || 'SHOP_NOW',
            angle: v.angle as any,
            tone: tone || 'conversational',
            targetDemographic: v.targetDemographic || demographics[0] || null,
            hookType: v.hookType || null,
            imageBriefJson: v.imageBrief || null,
            generationId,
            status: 'PENDING',
          },
        });
      })
    );

    // Track usage
    const month = new Date().toISOString().slice(0, 7);
    await prisma.usageRecord.upsert({
      where: { workspaceId_month: { workspaceId, month } },
      create: { workspaceId, month, variantsGen: variants.length },
      update: { variantsGen: { increment: variants.length } },
    });

    await prisma.activityLog.create({
      data: {
        workspaceId,
        actor: session.user.id,
        action: 'variants.generated',
        entityType: 'AdVariant',
        entityId: generationId,
        details: { count: variants.length, angles, productId },
      },
    });

    return apiSuccess({ generationId, variants }, 201);
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[POST /api/variants/generate]', err);
    return apiError('Failed to generate variants', 500);
  }
}

function buildVariantPrompt(
  product: { title: string; description: string | null; price: any; tags: string[]; productType: string | null },
  count: number,
  angles: string[],
  demographics: string[],
  tone?: string,
): string {
  return `You are an expert direct-response copywriter for Meta/Facebook ads. Generate ${count} ad copy variants for the following product.

PRODUCT:
- Name: ${product.title}
- Description: ${product.description || 'N/A'}
- Price: $${product.price}
- Type: ${product.productType || 'N/A'}
- Tags: ${product.tags.join(', ') || 'N/A'}

ANGLES TO USE (distribute evenly across variants):
${angles.map((a) => `- ${a}`).join('\n')}

${demographics.length > 0 ? `TARGET DEMOGRAPHICS:\n${demographics.map((d) => `- ${d}`).join('\n')}` : ''}

${tone ? `TONE: ${tone}` : 'TONE: conversational, authentic'}

For each variant, generate:
1. headline (max 40 chars, punchy)
2. primaryText (the main ad copy, 50-150 words, with a strong hook in the first line)
3. description (one line supporting text, max 30 words)
4. callToAction (one of: SHOP_NOW, LEARN_MORE, GET_OFFER, BUY_NOW, SIGN_UP)
5. angle (which angle from the list above)
6. targetDemographic (e.g. "25-34_female")
7. hookType (e.g. "question", "statistic", "bold_claim", "story", "problem_agitate")
8. imageBrief (JSON object with: style, mood, mainSubject, textOverlay, colorScheme)

Return ONLY a valid JSON array of objects with these exact keys. No markdown, no explanation.`;
}
