let inMemoryToken: string | null = null;

export function setInMemoryToken(token: string | null) {
  inMemoryToken = token;
}

export function getInMemoryToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const API_BASE_URL = (
  (import.meta.env['VITE_API_BASE_URL'] as string | undefined) || ''
).replace(/\/+$/, '');

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  overrideToken?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'AlconWide');
  const token = overrideToken ?? inMemoryToken;
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const url = /^https?:\/\//i.test(path) ? path : `${API_BASE_URL}${path}`;
  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    let msg =
      data && typeof data === 'object' && typeof data.error === 'string'
        ? data.error
        : '';
    if (!msg) {
      if (response.status === 404 && path.startsWith('/api/')) {
        msg =
          'The backend service is unavailable on this link (404). Please open the live app URL or try again after the server restarts.';
      } else if (response.status === 502 || response.status === 503 || response.status === 504) {
        msg = 'The server is temporarily unavailable. Please wait a moment and try again.';
      } else {
        msg = `Request failed (${response.status}). Please try again.`;
      }
    }
    throw new ApiError(msg, response.status);
  }

  if (!isJson || data === null) {
    throw new ApiError(
      'Unable to reach the server API right now. Please refresh and try again.',
      response.status || 502,
    );
  }

  return data as T;
}
