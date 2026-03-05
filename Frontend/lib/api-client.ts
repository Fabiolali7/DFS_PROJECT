/**
 * Unified API Client
 * Provides a centralized, type-safe API client with error handling
 */

// When running behind Nginx in production, use same-origin requests (no hardcoded host/port).
// In development, call the backend on the SAME host as the frontend (so it works via Network URL too).
// Example: frontend http://10.102.x.x:3000 -> backend http://10.102.x.x:8005
const dedupe = (values: string[]) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
};

const DEV_HOSTNAME =
  typeof window !== 'undefined' ? window.location.hostname : 'localhost';
const DEV_BACKEND_HOST =
  DEV_HOSTNAME === 'localhost' ? '127.0.0.1' : DEV_HOSTNAME;

const CURRENT_ORIGIN =
  typeof window !== 'undefined' ? window.location.origin : '';

const normalizeBaseUrl = (value: string) => value.replace(/\/+$/, '');

const IS_LOCAL =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1');

const dropFrontendOrigin = (values: string[]) =>
  values.filter((v) => {
    if (!v) return false;
    const norm = normalizeBaseUrl(v);
    // Guardrail: never allow API base URL to point to the frontend dev server origin,
    // otherwise requests will go to :3000 (your current symptom).
    if (CURRENT_ORIGIN && norm === normalizeBaseUrl(CURRENT_ORIGIN)) return false;
    return true;
  });

const API_BASE_URLS = import.meta.env.DEV
  ? dedupe(
      dropFrontendOrigin([
        // Prefer IPv4 loopback on Windows to avoid localhost -> ::1 issues.
        `http://${DEV_BACKEND_HOST}:8005`,
        // Also keep hostname-based option for LAN testing.
        `http://${DEV_HOSTNAME}:8005`,
        'http://127.0.0.1:8005',
        'http://localhost:8005',
        // Keep env override last so a stale machine-level env var can't break local dev.
        import.meta.env.VITE_API_BASE_URL,
      ].filter(Boolean) as string[])
    )
  : dedupe(
      dropFrontendOrigin([
        // In production builds, prefer explicit configuration if provided.
        import.meta.env.VITE_API_BASE_URL,
        // If someone runs the production build locally without a reverse proxy, still work.
        ...(IS_LOCAL ? ['http://127.0.0.1:8005', 'http://localhost:8005'] : ['']),
      ].filter(Boolean) as string[])
    );

// Final fallback to avoid accidentally using same-origin.
if (!API_BASE_URLS.length && IS_LOCAL) {
  API_BASE_URLS.push('http://127.0.0.1:8005');
}

if (import.meta.env.DEV) {
  // Helpful when diagnosing "frontend not calling correct backend"
  // (check browser devtools console).
  // eslint-disable-next-line no-console
  console.info('[api-client] API_BASE_URLS:', [...API_BASE_URLS]);
}
const TOKEN_KEY = 'token';

export interface ApiError {
  message: string;
  status?: number;
  detail?: string;
}

/**
 * Get stored authentication token
 */
export const getToken = (): string | null => {
  return localStorage.getItem(TOKEN_KEY);
};

/**
 * Set authentication token
 */
export const setToken = (token: string): void => {
  localStorage.setItem(TOKEN_KEY, token);
};

/**
 * Remove authentication token
 */
export const removeToken = (): void => {
  localStorage.removeItem(TOKEN_KEY);
};

/**
 * Get authorization header
 */
const getAuthHeader = (): Record<string, string> => {
  const token = getToken();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
};

/**
 * API Client class with error handling and request interceptors
 */
class ApiClient {
  private baseUrls: string[];

  constructor(baseUrls: string[]) {
    this.baseUrls = baseUrls.length ? baseUrls : [''];
  }

  /**
   * Make an API request with error handling
   */
  async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    try {
      const attemptFetch = async (baseUrl: string): Promise<Response> => {
        const url = `${baseUrl}${endpoint}`;
        if (import.meta.env.DEV && endpoint.startsWith('/auth/')) {
          // eslint-disable-next-line no-console
          console.info('[api-client] request', options.method ?? 'GET', url);
        }
        return fetch(url, {
          ...options,
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeader(),
            ...options.headers,
          },
        });
      };

      let response: Response | null = null;
      let lastUrl = '';
      let lastError: unknown = null;

      for (const baseUrl of this.baseUrls) {
        lastUrl = `${baseUrl}${endpoint}`;
        try {
          const res = await attemptFetch(baseUrl);

          // If we clearly hit the wrong backend (route missing / method not allowed),
          // try the next base URL instead of failing immediately.
          if (!res.ok && (res.status === 404 || res.status === 405)) {
            response = res;
            continue;
          }

          response = res;
          break;
        } catch (error) {
          lastError = error;
          // Fetch throws TypeError for network failures, but the message varies by browser/OS.
          // Always try the next base URL on TypeError, and only bail out on non-network errors.
          if (!(error instanceof TypeError)) throw error;
        }
      }

      if (!response) {
        console.error('Network fetch error:', lastError);
        console.error('Attempted URL:', lastUrl);
        console.error('API Base URLs:', this.baseUrls);
        throw new Error(
          `Network error calling ${lastUrl || endpoint}. Please check your connection and try again.`
        );
      }

      // Handle 401 Unauthorized
      if (response.status === 401) {
        removeToken();
        throw new Error('Session expired. Please login again.');
      }

      // Handle non-OK responses
      if (!response.ok) {
        const error = await response.json().catch(() => ({ 
          detail: response.statusText 
        }));
        throw new Error(error.detail || `HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      // Handle network errors with more detailed logging
      if (error instanceof TypeError) {
        console.error('Network fetch error:', error);
        console.error('API Base URLs:', this.baseUrls);
        throw new Error('Network error. Please check your connection and try again.');
      }
      // Log other errors for debugging
      console.error('API request error:', error);
      console.error('API Base URLs:', this.baseUrls);
      
      // Re-throw other errors
      throw error;
    }
  }

  /**
   * GET request
   */
  async get<T>(endpoint: string, params?: Record<string, string | number | boolean>): Promise<T> {
    let url = endpoint;
    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          searchParams.append(key, String(value));
        }
      });
      url = `${endpoint}?${searchParams.toString()}`;
    }
    return this.request<T>(url, { method: 'GET' });
  }

  /**
   * POST request
   */
  async post<T>(endpoint: string, data?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  /**
   * PUT request
   */
  async put<T>(endpoint: string, data?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  /**
   * DELETE request
   */
  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }
}

// Export singleton instance
export const apiClient = new ApiClient(API_BASE_URLS);

