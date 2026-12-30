import { handleLocalApiRequest, LocalApiError } from './local-backend.ts';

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

export const USE_REMOTE_BACKEND =
  (import.meta.env['VITE_USE_BACKEND'] as string | undefined) === 'true';

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  overrideToken?: string,
): Promise<T> {
  if (!USE_REMOTE_BACKEND) {
    try {
      return await handleLocalApiRequest<T>(path, options, overrideToken);
    } catch (err) {
      if (err instanceof LocalApiError) {
        throw new ApiError(err.message, err.status);
      }
      throw new ApiError(
        err instanceof Error ? err.message : 'Something went wrong. Please try again.',
        500,
      );
    }
  }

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
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      'Cannot connect to the backend server right now. Please check your connection or backend CORS/URL settings.',
      0,
    );
  }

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
