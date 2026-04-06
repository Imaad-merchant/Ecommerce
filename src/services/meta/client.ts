/**
 * Meta Ads API Client - v19.0 with rate limiting, retry, and batch support
 */

interface MetaApiResponse<T = unknown> {
  data?: T;
  paging?: {
    cursors?: { before: string; after: string };
    next?: string;
    previous?: string;
  };
  error?: MetaApiErrorBody;
}

interface MetaApiErrorBody {
  message: string;
  type: string;
  code: number;
  error_subcode?: number;
  fbtrace_id?: string;
}

interface BatchRequest {
  method: 'GET' | 'POST' | 'DELETE';
  relative_url: string;
  body?: string;
}

interface BatchResponse {
  code: number;
  headers: Array<{ name: string; value: string }>;
  body: string;
}

interface RateLimitState {
  tokens: number;
  maxTokens: number;
  lastRefill: number;
  refillRate: number;
}

export class MetaAdsClient {
  private readonly accessToken: string;
  private readonly adAccountId: string;
  private readonly baseUrl = 'https://graph.facebook.com/v19.0';
  private readonly rateLimiter: RateLimitState;

  // Retry configuration
  private readonly maxRetries = 4;
  private readonly baseDelayMs = 1000;

  constructor(accessToken: string, adAccountId: string) {
    this.accessToken = accessToken;
    this.adAccountId = adAccountId.startsWith('act_')
      ? adAccountId
      : `act_${adAccountId}`;

    // Meta Marketing API: ~200 calls per hour per ad account
    // Conservative: ~3 req/sec with burst capacity
    this.rateLimiter = {
      tokens: 10,
      maxTokens: 10,
      lastRefill: Date.now(),
      refillRate: 3 / 1000,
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

        if (error instanceof MetaApiError) {
          // Don't retry permission errors or invalid params
          if (
            error.code === 10 || // Permission denied
            error.code === 100 || // Invalid parameter
            error.code === 190   // Invalid OAuth token
          ) {
            throw error;
          }

          // Rate limit: code 32 or 4
          if (error.code === 32 || error.code === 4) {
            const delay = Math.min(60000, this.baseDelayMs * Math.pow(2, attempt + 2));
            await this.sleep(delay);
            continue;
          }
        }

        if (attempt < this.maxRetries) {
          const delay =
            this.baseDelayMs * Math.pow(2, attempt) + Math.random() * 500;
          await this.sleep(delay);
        }
      }
    }

    throw lastError ?? new Error('Meta API request failed after retries');
  }

  // ── Core HTTP Methods ────────────────────────────────────────

  async get<T = unknown>(
    endpoint: string,
    params: Record<string, string> = {}
  ): Promise<T> {
    return this.withRetry(async () => {
      const url = new URL(`${this.baseUrl}/${endpoint}`);
      url.searchParams.set('access_token', this.accessToken);
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
      }

      const response = await fetch(url.toString());
      const json = (await response.json()) as MetaApiResponse<T>;

      if (json.error) {
        throw new MetaApiError(
          json.error.message,
          json.error.code,
          json.error.error_subcode,
          json.error.fbtrace_id
        );
      }

      return json as unknown as T;
    });
  }

  async post<T = unknown>(
    endpoint: string,
    body: Record<string, unknown> = {}
  ): Promise<T> {
    return this.withRetry(async () => {
      const url = `${this.baseUrl}/${endpoint}`;

      const formData = new URLSearchParams();
      formData.set('access_token', this.accessToken);
      for (const [key, value] of Object.entries(body)) {
        formData.set(
          key,
          typeof value === 'object' ? JSON.stringify(value) : String(value)
        );
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString(),
      });

      const json = (await response.json()) as MetaApiResponse<T>;

      if (json.error) {
        throw new MetaApiError(
          json.error.message,
          json.error.code,
          json.error.error_subcode,
          json.error.fbtrace_id
        );
      }

      return json as unknown as T;
    });
  }

  async delete(endpoint: string): Promise<{ success: boolean }> {
    return this.withRetry(async () => {
      const url = new URL(`${this.baseUrl}/${endpoint}`);
      url.searchParams.set('access_token', this.accessToken);

      const response = await fetch(url.toString(), { method: 'DELETE' });
      const json = (await response.json()) as MetaApiResponse & {
        success?: boolean;
      };

      if (json.error) {
        throw new MetaApiError(
          json.error.message,
          json.error.code,
          json.error.error_subcode,
          json.error.fbtrace_id
        );
      }

      return { success: json.success ?? true };
    });
  }

  // ── Pagination ───────────────────────────────────────────────

  async getAllPages<T = unknown>(
    endpoint: string,
    params: Record<string, string> = {}
  ): Promise<T[]> {
    const allItems: T[] = [];
    let url: string | null = null;

    // First request
    const firstUrl = new URL(`${this.baseUrl}/${endpoint}`);
    firstUrl.searchParams.set('access_token', this.accessToken);
    for (const [key, value] of Object.entries(params)) {
      firstUrl.searchParams.set(key, value);
    }
    url = firstUrl.toString();

    while (url) {
      await this.acquireToken();

      const response = await fetch(url);
      const json = (await response.json()) as MetaApiResponse<T[]>;

      if (json.error) {
        throw new MetaApiError(
          json.error.message,
          json.error.code,
          json.error.error_subcode,
          json.error.fbtrace_id
        );
      }

      if (json.data) {
        allItems.push(...json.data);
      }

      url = json.paging?.next ?? null;
    }

    return allItems;
  }

  // ── Batch API ────────────────────────────────────────────────

  async batch(requests: BatchRequest[]): Promise<BatchResponse[]> {
    // Meta batch limit is 50 per request
    const batchSize = 50;
    const allResponses: BatchResponse[] = [];

    for (let i = 0; i < requests.length; i += batchSize) {
      const chunk = requests.slice(i, i + batchSize);

      const result = await this.post<BatchResponse[]>('', {
        batch: chunk,
        include_headers: false,
      });

      // The batch response comes as the top-level array
      const responses = Array.isArray(result) ? result : [result];
      allResponses.push(...(responses as BatchResponse[]));
    }

    return allResponses;
  }

  // ── Helper: Upload image via form ────────────────────────────

  async postFormData<T = unknown>(
    endpoint: string,
    formData: FormData
  ): Promise<T> {
    return this.withRetry(async () => {
      const url = new URL(`${this.baseUrl}/${endpoint}`);
      url.searchParams.set('access_token', this.accessToken);

      const response = await fetch(url.toString(), {
        method: 'POST',
        body: formData,
      });

      const json = (await response.json()) as MetaApiResponse<T>;

      if (json.error) {
        throw new MetaApiError(
          json.error.message,
          json.error.code,
          json.error.error_subcode,
          json.error.fbtrace_id
        );
      }

      return json as unknown as T;
    });
  }

  // ── Accessors ────────────────────────────────────────────────

  getAdAccountId(): string {
    return this.adAccountId;
  }

  getAccessToken(): string {
    return this.accessToken;
  }
}

// ── Error Class ──────────────────────────────────────────────

export class MetaApiError extends Error {
  public readonly code: number;
  public readonly errorSubcode?: number;
  public readonly fbtraceId?: string;

  constructor(
    message: string,
    code: number,
    errorSubcode?: number,
    fbtraceId?: string
  ) {
    super(message);
    this.name = 'MetaApiError';
    this.code = code;
    this.errorSubcode = errorSubcode;
    this.fbtraceId = fbtraceId;
  }
}
