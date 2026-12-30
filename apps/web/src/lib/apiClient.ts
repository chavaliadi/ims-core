import { apiErrorResponseSchema, type ErrorCode } from '@ims/shared';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: unknown[];
  readonly requestId: string;

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    details: unknown[] = [],
    requestId = '',
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  headers?: Record<string, string>;
  skipUnauthorizedRedirect?: boolean;
}

export function buildApiUrl(path: string): string {
  const normalizedBase = API_BASE_URL.replace(/\/$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  let fetchBody: BodyInit | undefined;

  if (options.formData) {
    fetchBody = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(options.body);
  }

  const response = await fetch(buildApiUrl(path), {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
    body: fetchBody,
  });

  if (!response.ok) {
    let parsedError: ApiClientError | null = null;
    try {
      const json: unknown = await response.json();
      const result = apiErrorResponseSchema.safeParse(json);
      if (result.success) {
        parsedError = new ApiClientError(
          response.status,
          result.data.error.code,
          result.data.error.message,
          result.data.error.details,
          result.data.error.requestId,
        );
      }
    } catch {
      parsedError = null;
    }

    const err =
      parsedError ??
      new ApiClientError(
        response.status,
        'INTERNAL',
        response.statusText || 'Request failed.',
      );

    if (response.status === 401 && !options.skipUnauthorizedRedirect && onUnauthorized) {
      onUnauthorized();
    }

    throw err;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function buildQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const str = search.toString();
  return str.length > 0 ? `?${str}` : '';
}
