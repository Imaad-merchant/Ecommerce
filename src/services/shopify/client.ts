/**
 * Shopify Client - GraphQL + REST with rate limiting and retry
 */

interface ShopifyRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
}

interface ShopifyGraphQLResponse<T = unknown> {
  data: T;
  errors?: Array<{ message: string; locations?: Array<{ line: number; column: number }> }>;
  extensions?: {
    cost: {
      requestedQueryCost: number;
      actualQueryCost: number;
      throttleStatus: {
        maximumAvailable: number;
        currentlyAvailable: number;
        restoreRate: number;
      };
    };
  };
}

interface RateLimitState {
  tokens: number;
  maxTokens: number;
  lastRefill: number;
  refillRate: number; // tokens per ms
}

export class ShopifyClient {
  private readonly domain: string;
  private readonly accessToken: string;
  private readonly apiVersion = '2024-10';
  private readonly rateLimiter: RateLimitState;

  // Retry configuration
  private readonly maxRetries = 3;
  private readonly baseDelayMs = 500;

  constructor(domain: string, accessToken: string) {
    this.domain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    this.accessToken = accessToken;

    // Shopify REST: 4 requests/sec = 4 tokens, refill 4/sec
    this.rateLimiter = {
      tokens: 4,
      maxTokens: 4,
      lastRefill: Date.now(),
      refillRate: 4 / 1000, // 4 per second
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

      // Wait for one token to be available
      const waitMs = Math.ceil((1 - this.rateLimiter.tokens) / this.rateLimiter.refillRate);
      await this.sleep(waitMs);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // ── Retry with Exponential Backoff ───────────────────────────

  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        await this.acquireToken();
        return await fn();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // Don't retry 4xx errors except 429 (rate limit) and 423 (locked)
        if (error instanceof ShopifyApiError) {
          if (error.statusCode >= 400 && error.statusCode < 500 &&
              error.statusCode !== 429 && error.statusCode !== 423) {
            throw error;
          }

          // For 429, use Retry-After header if available
          if (error.statusCode === 429 && error.retryAfter) {
            await this.sleep(error.retryAfter * 1000);
            continue;
          }
        }

        if (attempt < this.maxRetries) {
          const delay = this.baseDelayMs * Math.pow(2, attempt) + Math.random() * 200;
          await this.sleep(delay);
        }
      }
    }

    throw lastError ?? new Error('Request failed after retries');
  }

  // ── GraphQL API ──────────────────────────────────────────────

  async graphql<T = unknown>(
    query: string,
    variables?: Record<string, unknown>
  ): Promise<ShopifyGraphQLResponse<T>> {
    return this.withRetry(async () => {
      const url = `https://${this.domain}/admin/api/${this.apiVersion}/graphql.json`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Access-Token': this.accessToken,
        },
        body: JSON.stringify({ query, variables }),
      });

      if (!response.ok) {
        const retryAfter = response.headers.get('Retry-After');
        throw new ShopifyApiError(
          `Shopify GraphQL error: ${response.status} ${response.statusText}`,
          response.status,
          retryAfter ? parseInt(retryAfter, 10) : undefined
        );
      }

      const json = (await response.json()) as ShopifyGraphQLResponse<T>;

      if (json.errors && json.errors.length > 0) {
        const messages = json.errors.map((e) => e.message).join('; ');
        throw new ShopifyApiError(`Shopify GraphQL errors: ${messages}`, 400);
      }

      return json;
    });
  }

  // ── REST API ─────────────────────────────────────────────────

  async rest<T = unknown>(
    endpoint: string,
    options: ShopifyRequestOptions = {}
  ): Promise<T> {
    return this.withRetry(async () => {
      const url = `https://${this.domain}/admin/api/${this.apiVersion}/${endpoint}`;
      const { method = 'GET', body, headers = {} } = options;

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Access-Token': this.accessToken,
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      });

      if (!response.ok) {
        const retryAfter = response.headers.get('Retry-After');
        const errorBody = await response.text().catch(() => '');
        throw new ShopifyApiError(
          `Shopify REST error: ${response.status} ${response.statusText} - ${errorBody}`,
          response.status,
          retryAfter ? parseInt(retryAfter, 10) : undefined
        );
      }

      return (await response.json()) as T;
    });
  }

  // ── Paginated GraphQL ────────────────────────────────────────

  async graphqlPaginated<TNode, TData = unknown>(
    query: string,
    variables: Record<string, unknown>,
    extractConnection: (data: TData) => {
      edges: Array<{ node: TNode; cursor: string }>;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    }
  ): Promise<TNode[]> {
    const allNodes: TNode[] = [];
    let cursor: string | null = null;
    let hasNextPage = true;

    while (hasNextPage) {
      const response = await this.graphql<TData>(query, {
        ...variables,
        cursor,
      });

      const connection = extractConnection(response.data);
      for (const edge of connection.edges) {
        allNodes.push(edge.node);
      }

      hasNextPage = connection.pageInfo.hasNextPage;
      cursor = connection.pageInfo.endCursor;
    }

    return allNodes;
  }

  // ── Paginated REST (Link header) ─────────────────────────────

  async restPaginated<T = unknown>(
    endpoint: string,
    extractKey: string
  ): Promise<T[]> {
    const allItems: T[] = [];
    let url: string | null =
      `https://${this.domain}/admin/api/${this.apiVersion}/${endpoint}`;

    while (url) {
      await this.acquireToken();

      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Access-Token': this.accessToken,
        },
      });

      if (!response.ok) {
        throw new ShopifyApiError(
          `Shopify REST paginated error: ${response.status}`,
          response.status
        );
      }

      const json = await response.json();
      const items = (json as Record<string, T[]>)[extractKey];
      if (items) {
        allItems.push(...items);
      }

      // Parse Link header for next page
      const linkHeader = response.headers.get('Link');
      url = this.parseNextLink(linkHeader);
    }

    return allItems;
  }

  private parseNextLink(linkHeader: string | null): string | null {
    if (!linkHeader) return null;

    const parts = linkHeader.split(',');
    for (const part of parts) {
      const match = part.match(/<([^>]+)>;\s*rel="next"/);
      if (match) return match[1];
    }
    return null;
  }

  // ── Webhooks ─────────────────────────────────────────────────

  async registerWebhook(topic: string, callbackUrl: string): Promise<unknown> {
    return this.rest('webhooks.json', {
      method: 'POST',
      body: {
        webhook: {
          topic,
          address: callbackUrl,
          format: 'json',
        },
      },
    });
  }

  async listWebhooks(): Promise<unknown> {
    return this.rest('webhooks.json');
  }
}

// ── Error Class ──────────────────────────────────────────────

export class ShopifyApiError extends Error {
  public readonly statusCode: number;
  public readonly retryAfter?: number;

  constructor(message: string, statusCode: number, retryAfter?: number) {
    super(message);
    this.name = 'ShopifyApiError';
    this.statusCode = statusCode;
    this.retryAfter = retryAfter;
  }
}
