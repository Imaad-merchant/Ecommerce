import { RATE_LIMITS, API_VERSIONS } from '@adpilot/config';

interface MetaApiResponse<T = unknown> {
  data?: T;
  error?: { message: string; type: string; code: number; error_subcode?: number };
  paging?: { cursors: { after: string }; next?: string };
}

export class MetaAdsClient {
  private accessToken: string;
  private adAccountId: string;
  private requestCount = 0;
  private windowStart = Date.now();

  constructor(accessToken: string, adAccountId: string) {
    this.accessToken = accessToken;
    this.adAccountId = adAccountId;
  }

  get accountId(): string {
    return this.adAccountId.startsWith('act_') ? this.adAccountId : `act_${this.adAccountId}`;
  }

  async get<T = unknown>(path: string, params: Record<string, string> = {}): Promise<T> {
    return this.request<T>('GET', path, params);
  }

  async post<T = unknown>(path: string, data: Record<string, unknown> = {}): Promise<T> {
    return this.request<T>('POST', path, undefined, data);
  }

  async delete(path: string): Promise<void> {
    await this.request('DELETE', path);
  }

  async getAllPages<T = unknown>(path: string, params: Record<string, string> = {}): Promise<T[]> {
    const results: T[] = [];
    let url: string | null = this.buildUrl(path, params);

    while (url) {
      await this.enforceRateLimit();
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });
      const json = (await response.json()) as MetaApiResponse<T[]>;

      if (json.error) throw new MetaApiError(json.error);
      if (json.data) results.push(...json.data);

      url = json.paging?.next ?? null;
    }

    return results;
  }

  async batch(requests: { method: string; relative_url: string; body?: string }[]): Promise<unknown[]> {
    const results: unknown[] = [];

    // Process in chunks of RATE_LIMITS.meta.batchSize
    for (let i = 0; i < requests.length; i += RATE_LIMITS.meta.batchSize) {
      const chunk = requests.slice(i, i + RATE_LIMITS.meta.batchSize);
      await this.enforceRateLimit();

      const response = await fetch(
        `https://graph.facebook.com/${API_VERSIONS.meta}/`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            access_token: this.accessToken,
            batch: chunk.map(r => ({
              method: r.method,
              relative_url: r.relative_url,
              body: r.body,
            })),
          }),
        },
      );

      const batchResults = await response.json();
      results.push(...(Array.isArray(batchResults) ? batchResults : []));
    }

    return results;
  }

  private async request<T>(
    method: string,
    path: string,
    params?: Record<string, string>,
    data?: Record<string, unknown>,
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= RATE_LIMITS.meta.maxRetries; attempt++) {
      await this.enforceRateLimit();

      try {
        const url = this.buildUrl(path, params);
        const options: RequestInit = {
          method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.accessToken}`,
          },
        };

        if (data && (method === 'POST' || method === 'PUT')) {
          options.body = JSON.stringify(data);
        }

        const response = await fetch(url, options);
        const json = (await response.json()) as MetaApiResponse<T>;

        if (json.error) {
          // Rate limit - wait and retry
          if (json.error.code === 32 || json.error.code === 4) {
            const delay = RATE_LIMITS.meta.retryBaseDelayMs * Math.pow(2, attempt);
            await this.sleep(delay);
            continue;
          }
          throw new MetaApiError(json.error);
        }

        return (json.data ?? json) as T;
      } catch (err) {
        lastError = err as Error;
        if (err instanceof MetaApiError && !err.isRetryable) throw err;
        if (attempt < RATE_LIMITS.meta.maxRetries) {
          await this.sleep(RATE_LIMITS.meta.retryBaseDelayMs * Math.pow(2, attempt));
        }
      }
    }

    throw lastError || new Error('Meta API request failed after retries');
  }

  private buildUrl(path: string, params?: Record<string, string>): string {
    const base = `https://graph.facebook.com/${API_VERSIONS.meta}/${path}`;
    if (!params || Object.keys(params).length === 0) return base;
    const searchParams = new URLSearchParams(params);
    return `${base}?${searchParams.toString()}`;
  }

  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const hourMs = 60 * 60 * 1000;

    if (now - this.windowStart > hourMs) {
      this.requestCount = 0;
      this.windowStart = now;
    }

    if (this.requestCount >= RATE_LIMITS.meta.maxRequestsPerHour) {
      const waitTime = hourMs - (now - this.windowStart) + 1000;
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

export class MetaApiError extends Error {
  code: number;
  type: string;
  subcode?: number;

  constructor(error: { message: string; type: string; code: number; error_subcode?: number }) {
    super(error.message);
    this.name = 'MetaApiError';
    this.code = error.code;
    this.type = error.type;
    this.subcode = error.error_subcode;
  }

  get isRetryable(): boolean {
    return [1, 2, 4, 17, 32, 341].includes(this.code);
  }
}
