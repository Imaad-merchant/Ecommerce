/**
 * AI Client - Anthropic SDK wrapper with structured output and rate limiting
 */

import Anthropic from '@anthropic-ai/sdk';

// ── Types ───────────────────────────────────────────────────

interface GenerateOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
}

interface ToolSchema {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

interface RateLimitState {
  tokens: number;
  maxTokens: number;
  lastRefill: number;
  refillRate: number;
}

// ── AI Client ───────────────────────────────────────────────

export class AIClient {
  private readonly client: Anthropic;
  private readonly defaultModel: string;
  private readonly rateLimiter: RateLimitState;

  // Retry configuration
  private readonly maxRetries = 3;
  private readonly baseDelayMs = 1000;

  constructor(options?: { apiKey?: string; model?: string }) {
    this.client = new Anthropic({
      apiKey: options?.apiKey ?? process.env.ANTHROPIC_API_KEY,
    });

    this.defaultModel = options?.model ?? 'claude-sonnet-4-20250514';

    // Rate limit: ~5 req/sec conservative
    this.rateLimiter = {
      tokens: 5,
      maxTokens: 5,
      lastRefill: Date.now(),
      refillRate: 5 / 1000,
    };
  }

  // ── Rate Limiting ────────────────────────────────────────────

  private async acquireToken(): Promise<void> {
    while (true) {
      const now = Date.now();
      const elapsed = now - this.rateLimiter.lastRefill;
      const refilled = elapsed * this.rateLimiter.refillRate;

      this.rateLimiter.tokens = Math.min(
        this.rateLimiter.maxTokens,
        this.rateLimiter.tokens + refilled
      );
      this.rateLimiter.lastRefill = now;

      if (this.rateLimiter.tokens >= 1) {
        this.rateLimiter.tokens -= 1;
        return;
      }

      const waitMs = Math.ceil(
        (1 - this.rateLimiter.tokens) / this.rateLimiter.refillRate
      );
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  // ── Retry Logic ──────────────────────────────────────────────

  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        await this.acquireToken();
        return await fn();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // Don't retry auth errors or invalid requests
        if (error instanceof Anthropic.AuthenticationError) throw error;
        if (error instanceof Anthropic.BadRequestError) throw error;

        // Retry on rate limit and server errors
        if (
          error instanceof Anthropic.RateLimitError ||
          error instanceof Anthropic.InternalServerError ||
          error instanceof Anthropic.APIConnectionError
        ) {
          if (attempt < this.maxRetries) {
            const delay =
              this.baseDelayMs * Math.pow(2, attempt) + Math.random() * 500;
            await new Promise((resolve) => setTimeout(resolve, delay));
            continue;
          }
        }

        if (attempt >= this.maxRetries) throw error;
      }
    }

    throw lastError ?? new Error('AI request failed after retries');
  }

  // ── Structured Output via tool_use ───────────────────────────

  async generate<T>(
    prompt: string,
    schema: ToolSchema,
    options: GenerateOptions = {}
  ): Promise<T> {
    return this.withRetry(async () => {
      const response = await this.client.messages.create({
        model: options.model ?? this.defaultModel,
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.7,
        system: options.systemPrompt ?? 'You are an expert digital marketer specializing in Meta/Facebook ads for e-commerce brands.',
        messages: [{ role: 'user', content: prompt }],
        tools: [
          {
            name: schema.name,
            description: schema.description,
            input_schema: schema.input_schema,
          },
        ],
        tool_choice: { type: 'tool', name: schema.name },
      });

      // Extract tool_use response
      const toolUseBlock = response.content.find(
        (block) => block.type === 'tool_use'
      );

      if (!toolUseBlock || toolUseBlock.type !== 'tool_use') {
        throw new Error('No tool_use response received from Claude');
      }

      return toolUseBlock.input as T;
    });
  }

  // ── Plain Text Generation ────────────────────────────────────

  async generateText(
    prompt: string,
    options: GenerateOptions = {}
  ): Promise<string> {
    return this.withRetry(async () => {
      const response = await this.client.messages.create({
        model: options.model ?? this.defaultModel,
        max_tokens: options.maxTokens ?? 2048,
        temperature: options.temperature ?? 0.7,
        system: options.systemPrompt ?? 'You are an expert digital marketer specializing in Meta/Facebook ads for e-commerce brands.',
        messages: [{ role: 'user', content: prompt }],
      });

      const textBlock = response.content.find(
        (block) => block.type === 'text'
      );

      if (!textBlock || textBlock.type !== 'text') {
        throw new Error('No text response received from Claude');
      }

      return textBlock.text;
    });
  }

  // ── Multi-turn for complex generation ────────────────────────

  async generateMultiTurn<T>(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    schema: ToolSchema,
    options: GenerateOptions = {}
  ): Promise<T> {
    return this.withRetry(async () => {
      const response = await this.client.messages.create({
        model: options.model ?? this.defaultModel,
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.7,
        system: options.systemPrompt ?? 'You are an expert digital marketer specializing in Meta/Facebook ads for e-commerce brands.',
        messages,
        tools: [
          {
            name: schema.name,
            description: schema.description,
            input_schema: schema.input_schema,
          },
        ],
        tool_choice: { type: 'tool', name: schema.name },
      });

      const toolUseBlock = response.content.find(
        (block) => block.type === 'tool_use'
      );

      if (!toolUseBlock || toolUseBlock.type !== 'tool_use') {
        throw new Error('No tool_use response received from Claude');
      }

      return toolUseBlock.input as T;
    });
  }
}

// ── Singleton ───────────────────────────────────────────────

let aiClientInstance: AIClient | null = null;

export function getAIClient(options?: { apiKey?: string; model?: string }): AIClient {
  if (!aiClientInstance) {
    aiClientInstance = new AIClient(options);
  }
  return aiClientInstance;
}
