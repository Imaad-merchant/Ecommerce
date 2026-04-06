import { NextRequest } from 'next/server';
import { prisma } from '@adpilot/db';
import { AIClient, AdCopyGenerator } from '@adpilot/services';
import { requireAuth, apiError, apiSuccess } from '@/lib/api-client';
import { z } from 'zod';

const generateSchema = z.object({
  productId: z.string(),
  count: z.number().min(1).max(20).optional(),
  angles: z.array(z.string()).optional(),
  tones: z.array(z.string()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const data = generateSchema.parse(body);

    // Verify product belongs to user's store
    const product = await prisma.product.findFirst({
      where: { id: data.productId, storeId: user.storeId },
    });

    if (!product) {
      return apiError('Product not found', 404);
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return apiError('AI service not configured', 503);
    }

    const aiClient = new AIClient(apiKey);
    const generator = new AdCopyGenerator(prisma, aiClient);

    const result = await generator.generateForProduct(data.productId, {
      count: data.count,
      angles: data.angles,
      tones: data.tones,
    });

    return apiSuccess(result, 201);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return apiError(err.errors.map(e => e.message).join(', '));
    }
    console.error('Ad generation failed:', err);
    return apiError('Failed to generate ad variations', 500);
  }
}
