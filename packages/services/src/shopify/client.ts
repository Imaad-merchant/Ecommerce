import { RATE_LIMITS, API_VERSIONS } from '@adpilot/config';

interface ShopifyRequestOptions {
  query: string;
  variables?: Record<string, unknown>;
}

export class ShopifyClient {
  private domain: string;
  private accessToken: string;
  private requestQueue: Array<() => Promise<void>> = [];
  private processing = false;
  private lastRequestTime = 0;

  constructor(domain: string, accessToken: string) {
    this.domain = domain;
    this.accessToken = accessToken;
  }

  async graphql<T = unknown>(options: ShopifyRequestOptions): Promise<T> {
    return this.withRateLimit(async () => {
      const url = `https://${this.domain}/admin/api/${API_VERSIONS.shopify}/graphql.json`;

      let lastError: Error | null = null;
      for (let attempt = 0; attempt <= RATE_LIMITS.shopify.maxRetries; attempt++) {
        try {
          const response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Shopify-Access-Token': this.accessToken,
            },
            body: JSON.stringify({
              query: options.query,
              variables: options.variables,
            }),
          });

          if (response.status === 429) {
            const retryAfter = parseFloat(response.headers.get('Retry-After') || '2');
            await this.sleep(retryAfter * 1000);
            continue;
          }

          if (!response.ok) {
            throw new Error(`Shopify API error: ${response.status} ${response.statusText}`);
          }

          const json = await response.json() as { data?: T; errors?: { message: string }[] };

          if (json.errors?.length) {
            const throttled = json.errors.some((e: { message: string }) => e.message.includes('Throttled'));
            if (throttled) {
              await this.sleep(RATE_LIMITS.shopify.retryBaseDelayMs * (attempt + 1));
              continue;
            }
            throw new Error(`Shopify GraphQL errors: ${json.errors.map((e: { message: string }) => e.message).join(', ')}`);
          }

          return json.data as T;
        } catch (err) {
          lastError = err as Error;
          if (attempt < RATE_LIMITS.shopify.maxRetries) {
            await this.sleep(RATE_LIMITS.shopify.retryBaseDelayMs * Math.pow(2, attempt));
          }
        }
      }

      throw lastError || new Error('Shopify request failed after retries');
    });
  }

  async rest<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
    return this.withRateLimit(async () => {
      const url = `https://${this.domain}/admin/api/${API_VERSIONS.shopify}/${path}`;

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Access-Token': this.accessToken,
        },
        body: body ? JSON.stringify(body) : undefined,
      });

      if (response.status === 429) {
        const retryAfter = parseFloat(response.headers.get('Retry-After') || '2');
        await this.sleep(retryAfter * 1000);
        return this.rest<T>(method, path, body);
      }

      if (!response.ok) {
        throw new Error(`Shopify REST error: ${response.status} ${response.statusText}`);
      }

      return response.json() as Promise<T>;
    });
  }

  private async withRateLimit<T>(fn: () => Promise<T>): Promise<T> {
    const minInterval = 1000 / RATE_LIMITS.shopify.maxRequestsPerSecond;
    const now = Date.now();
    const waitTime = Math.max(0, this.lastRequestTime + minInterval - now);

    if (waitTime > 0) {
      await this.sleep(waitTime);
    }

    this.lastRequestTime = Date.now();
    return fn();
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
