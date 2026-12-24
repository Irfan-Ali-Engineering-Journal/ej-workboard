export interface ApiErrorPayload {
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp?: string;
  path?: string;
}

export class ApiRequestError extends Error {
  public readonly statusCode: number;
  public readonly error: string;
  public readonly details?: string[];

  constructor(payload: ApiErrorPayload) {
    const normalizedMessage = Array.isArray(payload.message)
      ? payload.message.join(', ')
      : payload.message;
    super(normalizedMessage);
    this.name = 'ApiRequestError';
    this.statusCode = payload.statusCode;
    this.error = payload.error;
    this.details = Array.isArray(payload.message) ? payload.message : undefined;
  }
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

// In-memory token store (never persisted to localStorage).
let currentTokens: SessionTokens | null = null;
let refreshPromise: Promise<string | null> | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setSessionTokens(tokens: SessionTokens | null): void {
  currentTokens = tokens;
}

export function getSessionTokens(): SessionTokens | null {
  return currentTokens;
}

export function clearSessionTokens(): void {
  currentTokens = null;
}

export function registerUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

const API_BASE = '/api';

export interface ApiRequestOptions extends RequestInit {
  skipAuth?: boolean;
  skipAuthRefresh?: boolean;
  _isRetry?: boolean;
}

async function performRefresh(): Promise<string | null> {
  if (!currentTokens?.refreshToken) {
    return null;
  }

  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: currentTokens.refreshToken }),
      });

      if (!response.ok) {
        clearSessionTokens();
        unauthorizedHandler?.();
        return null;
      }

      const rotated = (await response.json()) as SessionTokens;
      setSessionTokens(rotated);
      return rotated.accessToken;
    } catch {
      clearSessionTokens();
      unauthorizedHandler?.();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function parseErrorResponse(response: Response): Promise<ApiRequestError> {
  let payload: ApiErrorPayload = {
    statusCode: response.status,
    error: response.statusText || 'Request Failed',
    message:
      response.status === 401
        ? 'Authentication required'
        : response.status === 403
          ? 'You do not have permission to perform this action'
          : response.status === 404
            ? 'Requested resource was not found'
            : response.status >= 500
              ? 'Server error. Please try again later.'
              : `Request failed with status ${response.status}`,
  };

  try {
    const parsed = (await response.json()) as Partial<ApiErrorPayload>;
    payload = { ...payload, ...parsed, statusCode: response.status };
  } catch {
    // Non-JSON response
  }

  return new ApiRequestError(payload);
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const {
    skipAuth = false,
    skipAuthRefresh = false,
    _isRetry = false,
    headers,
    ...rest
  } = options;

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string> | undefined),
  };

  if (!skipAuth && currentTokens?.accessToken) {
    requestHeaders.Authorization = `Bearer ${currentTokens.accessToken}`;
  }

  const response = await fetch(`${API_BASE}${normalizedPath}`, {
    ...rest,
    headers: requestHeaders,
  });

  if (
    response.status === 401 &&
    !skipAuth &&
    !skipAuthRefresh &&
    !_isRetry &&
    currentTokens?.refreshToken
  ) {
    const nextAccessToken = await performRefresh();
    if (nextAccessToken) {
      return apiRequest<T>(path, {
        ...options,
        _isRetry: true,
      });
    }
  }

  if (!response.ok) {
    const err = await parseErrorResponse(response);
    if (response.status === 401 && !skipAuth) {
      clearSessionTokens();
      unauthorizedHandler?.();
    }
    throw err;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
