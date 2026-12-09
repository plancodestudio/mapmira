/** Per-request options, accepted as the last argument of every method. */
export interface RequestOptions {
  /** Cancels the request (and any retry wait). */
  signal?: AbortSignal;
  /** Extra request headers, for example `Accept-Language` or `If-None-Match`. */
  headers?: Record<string, string>;
  /** Overrides the client's `timeoutMs` for this request. */
  timeoutMs?: number;
  /** Overrides the client's `maxRetries` for this request. */
  maxRetries?: number;
}

/** One API call, as described by the generated operation methods. */
export interface Call {
  method: 'GET' | 'POST';
  /** Path with `{name}` placeholders filled from `params`. */
  path: string;
  /** JSON request body. */
  body?: unknown;
  /** Path and query parameters. */
  params?: object;
  /** Query parameters whose array values are sent as repeated parameters. */
  repeat?: readonly string[];
  /** The answer is an image, returned as a Blob. */
  binary?: boolean;
}
