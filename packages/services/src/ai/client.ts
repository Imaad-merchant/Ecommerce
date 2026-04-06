import Anthropic from '@anthropic-ai/sdk';
import { RATE_LIMITS } from '@adpilot/config';

export class AIClient {
  private client: Anthropic;
  private requestCount = 0;
  private windowStart = Date.now();

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async generate<T>(
    systemPrompt: string,
    userPrompt: string,
    tools?: Anthropic.Messages.Tool[],
  ): Promise<T> {
    await this.enforceRateLimit();

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= RATE_LIMITS.claude.maxRetries; attempt++) {
      try {
        if (tools?.length) {
          // Use tool_use for structured output
          const response = await this.client.messages.create({
            model: 'claude-sonnet-4-20250514',
            max_tokens: RATE_LIMITS.claude.maxTokensPerRequest,
            system: systemPrompt,
            messages: [{ role: 'user', content: userPrompt }],
            tools,
            tool_choice: { type: 'tool', name: tools[0].name },
          });

          const toolBlock = response.content.find(
            (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use',
          );

          if (!toolBlock) throw new Error('No tool_use block in response');
          return toolBlock.input as T;
        } else {
          const response = await this.client.messages.create({
            model: 'claude-sonnet-4-20250514',
            max_tokens: RATE_LIMITS.claude.maxTokensPerRequest,
            system: systemPrompt,
            messages: [{ role: 'user', content: userPrompt }],
          });

          const textBlock = response.content.find(
            (b): b is Anthropic.Messages.TextBlock => b.type === 'text',
          );

          if (!textBlock) throw new Error('No text block in response');

          try {
            return JSON.parse(textBlock.text) as T;
          } catch {
            return textBlock.text as unknown as T;
          }
        }
      } catch (err: any) {
        lastError = err;
        if (err?.status === 429 || err?.status === 529) {
          await this.sleep(RATE_LIMITS.claude.retryBaseDelayMs * Math.pow(2, attempt));
          continue;
        }
        throw err;
      }
    }

    throw lastError || new Error('AI request failed after retries');
  }

  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const minuteMs = 60 * 1000;

    if (now - this.windowStart > minuteMs) {
      this.requestCount = 0;
      this.windowStart = now;
    }

    if (this.requestCount >= RATE_LIMITS.claude.maxRequestsPerMinute) {
      const waitTime = minuteMs - (now - this.windowStart) + 1000;
      await this.sleep(waitTime);
      this.requestCount = 0;
      this.windowStart = Date.now();
    }

    this.requestCount++;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
