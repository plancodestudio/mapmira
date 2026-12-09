import type { Problem } from './types.js';

/**
 * An error answer of the Mapmira API: an RFC 9457 problem details object with a stable `code`.
 * Branch on `code`; `detail` is for people and may change.
 */
export class MapmiraError extends Error {
  override readonly name = 'MapmiraError';
  /** HTTP status, for example 422. */
  readonly status: number;
  /** Stable error code, for example `invalid_field` or `rate_limited`. */
  readonly code: string;
  /** Explanation for people. */
  readonly detail: string;
  /** The request field or query parameter that failed validation, for example `points[3].at`. */
  readonly field?: string;
  /** `X-Request-Id` of the answer. Quote it when you report a problem. */
  readonly requestId?: string;
  /** `Retry-After` of the answer, in seconds. */
  readonly retryAfter?: number;
  /** The full problem details body, including fields such as `allowed`, `min`, `max` or `countryCode`. */
  readonly problem: Partial<Problem>;

  constructor(status: number, problem: Partial<Problem>, requestId?: string, retryAfter?: number) {
    const code = typeof problem.code === 'string' ? problem.code : `http_${status}`;
    const detail = typeof problem.detail === 'string' ? problem.detail : (problem.title ?? `HTTP ${status}`);
    super(`${status} ${code}: ${detail}`);
    this.status = status;
    this.code = code;
    this.detail = detail;
    if (typeof problem.field === 'string') this.field = problem.field;
    this.requestId = requestId ?? problem.requestId;
    this.retryAfter = retryAfter;
    this.problem = problem;
  }

  /** Reads an error answer. Bodies that are not problem details still give a MapmiraError. */
  static async fromResponse(res: Response): Promise<MapmiraError> {
    let problem: Partial<Problem> = {};
    try {
      const parsed: unknown = JSON.parse(await res.text());
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) problem = parsed as Partial<Problem>;
    } catch {
      // Not JSON (for example an empty 304 or a proxy's HTML page).
    }
    const requestId = res.headers.get('X-Request-Id') ?? undefined;
    return new MapmiraError(res.status, problem, requestId, parseRetryAfter(res.headers.get('Retry-After')));
  }
}

/** `Retry-After` as seconds: delay-seconds or an HTTP date. */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  if (/^\d+$/.test(value.trim())) return Number(value);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, (date - Date.now()) / 1000);
}
