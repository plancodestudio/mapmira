import { Operations } from './operations.js';
import { MapmiraError } from './errors.js';
import type { Call, RequestOptions } from './options.js';
import { VERSION } from './version.js';

export const DEFAULT_BASE_URL = 'https://api.mapmira.com';

export interface MapmiraOptions {
  /**
   * API key. Use a secret key (`sk_`) on servers and a public key (`pk_`) in web pages and apps.
   * Defaults to the `MAPMIRA_API_KEY` environment variable where one exists (Node, Deno, Bun).
   */
  apiKey?: string;
  /** API base URL. Default `https://api.mapmira.com`. */
  baseUrl?: string;
  /** `fetch` implementation. Default: the global `fetch`. */
  fetch?: typeof fetch;
  /** Retries after 429 and 503 answers, waiting for `Retry-After`. Default 2. */
  maxRetries?: number;
  /** Longest `Retry-After` the client waits for, in seconds; a longer one is thrown at once. Default 60. */
  maxRetryAfterSeconds?: number;
  /** Time limit per attempt in milliseconds, 0 for none. Default 30000. */
  timeoutMs?: number;
  /** Allows a secret key (`sk_`) in a browser. Do not: secret keys must never reach web pages. */
  dangerouslyAllowSecretKeyInBrowser?: boolean;
}

const globals = globalThis as {
  process?: { env?: Record<string, string | undefined>; versions?: { node?: string } };
  window?: unknown;
  document?: unknown;
};
const inBrowser = typeof globals.window !== 'undefined' && typeof globals.document !== 'undefined';
// User-Agent only where it cannot trigger a CORS preflight (Node, Bun, Deno's Node compatibility).
const sendUserAgent = typeof globals.process?.versions?.node === 'string' && !inBrowser;

/**
 * Client for the Mapmira API. Every method resolves to the `data` object of the answer
 * (or a `Blob` for map images) and throws a {@link MapmiraError} for error answers.
 *
 * Show `data.attribution` (or "© OpenStreetMap contributors") wherever you display results.
 */
export class Mapmira extends Operations {
  readonly baseUrl: string;
  readonly #apiKey: string;
  readonly #fetch: typeof fetch;
  readonly #maxRetries: number;
  readonly #maxRetryAfter: number;
  readonly #timeoutMs: number;

  constructor(options: MapmiraOptions = {}) {
    super();
    const apiKey = options.apiKey ?? globals.process?.env?.MAPMIRA_API_KEY;
    if (!apiKey) throw new TypeError('Mapmira: pass { apiKey } or set the MAPMIRA_API_KEY environment variable.');
    if (inBrowser && apiKey.startsWith('sk_') && !options.dangerouslyAllowSecretKeyInBrowser) {
      throw new TypeError('Mapmira: secret keys (sk_) must not be used in web pages. Use a public key (pk_).');
    }
    this.#apiKey = apiKey;
    this.baseUrl = new URL(options.baseUrl ?? DEFAULT_BASE_URL).href.replace(/\/+$/, '');
    this.#fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
    this.#maxRetries = options.maxRetries ?? 2;
    this.#maxRetryAfter = options.maxRetryAfterSeconds ?? 60;
    this.#timeoutMs = options.timeoutMs ?? 30_000;
  }

  protected async request<R>(call: Call, options: RequestOptions = {}): Promise<R> {
    const url = this.#url(call);
    const headers: Record<string, string> = { Authorization: `Bearer ${this.#apiKey}` };
    if (sendUserAgent) headers['User-Agent'] = `mapmira-js/${VERSION}`;
    let body: string | undefined;
    if (call.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(call.body);
    }
    Object.assign(headers, options.headers);
    const maxRetries = options.maxRetries ?? this.#maxRetries;

    for (let attempt = 0; ; attempt++) {
      try {
        return await this.#attempt<R>(url, { method: call.method, headers, body }, call, options);
      } catch (error) {
        const wait = error instanceof MapmiraError ? this.#retryDelay(error, attempt, maxRetries) : undefined;
        if (wait === undefined) throw error;
        await sleep(wait, options.signal);
      }
    }
  }

  async #attempt<R>(url: string, init: RequestInit, call: Call, options: RequestOptions): Promise<R> {
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? this.#timeoutMs;
    const timer = timeoutMs > 0
      ? setTimeout(() => controller.abort(new DOMException(`Mapmira: no answer within ${timeoutMs} ms`, 'TimeoutError')), timeoutMs)
      : undefined;
    const onAbort = () => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) onAbort();
    options.signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const res = await this.#fetch(url, { ...init, signal: controller.signal });
      if (!res.ok) throw await MapmiraError.fromResponse(res);
      if (call.binary) return (await res.blob()) as R;
      return ((await res.json()) as { data: R }).data;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
    }
  }

  /** Milliseconds to wait before the next attempt, or undefined to throw. Only 429 and 503 are retried. */
  #retryDelay(error: MapmiraError, attempt: number, maxRetries: number): number | undefined {
    if (attempt >= maxRetries) return undefined;
    if (error.status !== 429 && error.status !== 503) return undefined;
    if (error.code === 'quota_exceeded') return undefined; // resets at 00:00 UTC
    const seconds = error.retryAfter ?? 0.5 * 2 ** attempt * (0.5 + Math.random() / 2);
    return seconds > this.#maxRetryAfter ? undefined : seconds * 1000;
  }

  #url(call: Call): string {
    const params = (call.params ?? {}) as Record<string, unknown>;
    const inPath = new Set<string>();
    const path = call.path.replace(/\{(\w+)\}/g, (_, name: string) => {
      const value = params[name];
      if (value === undefined || value === null || value === '') throw new TypeError(`Mapmira: ${name} is required.`);
      inPath.add(name);
      return encodeURIComponent(String(value));
    });
    const query: string[] = [];
    const add = (name: string, value: unknown) => query.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`);
    for (const [name, value] of Object.entries(params)) {
      if (value === undefined || value === null || inPath.has(name)) continue;
      if (!Array.isArray(value)) add(name, value);
      else if (call.repeat?.includes(name)) value.forEach((v) => add(name, v));
      else add(name, value.join(','));
    }
    return this.baseUrl + path + (query.length ? `?${query.join('&')}` : '');
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}
