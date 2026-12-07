import type { ApiError } from '../types';

// Use relative URL so requests route through Vite proxy (safe for LAN access)
// VITE_API_URL only used if explicitly set in .env.production
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
  /** Jangan paksa muat-ulang ke /login saat refresh gagal (dipakai pemeriksaan sesi seperti /me). */
  skipAuthRedirect?: boolean;
}

class ApiClient {
  private accessToken: string | null = null;
  private refreshPromise: Promise<boolean> | null = null;

  setTokens(accessToken: string): void {
    this.accessToken = accessToken;
  }

  clearTokens(): void {
    this.accessToken = null;
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  isAuthenticated(): boolean {
    return !!this.accessToken;
  }

  private async refreshAccessToken(): Promise<boolean> {
    // If refresh is already in progress, wait for it
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': this.getCsrfToken(),
          },
          credentials: 'include',
        });

        if (!response.ok) {
          this.clearTokens();
          return false;
        }

        const data = await response.json();
        this.setTokens(data.data.access_token);
        return true;
      } catch {
        this.clearTokens();
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  async request<T>(
    endpoint: string,
    options: RequestOptions = {}
  ): Promise<T> {
    const { skipAuth, skipAuthRedirect, ...fetchOptions } = options;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((fetchOptions.headers as Record<string, string>) || {}),
    };

    // Add auth header if not skipped and token exists
    if (!skipAuth && this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }
    if (endpoint === '/auth/logout') {
      headers['X-CSRF-Token'] = this.getCsrfToken();
    }

    let response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...fetchOptions,
      headers,
      credentials: 'include',
    });

    if (response.status === 401 && !skipAuth) {
      const refreshed = await this.refreshAccessToken();
      
      if (refreshed) {
        // Retry original request with new token
        headers['Authorization'] = `Bearer ${this.accessToken}`;
        response = await fetch(`${API_BASE_URL}${endpoint}`, {
          ...fetchOptions,
          headers,
          credentials: 'include',
        });
      } else {
        // Refresh gagal. Untuk pemeriksaan sesi (mis. /me saat bootstrap), jangan
        // paksa muat-ulang: routing sudah menangani keadaan belum login, dan
        // redirect paksa di sini membuat /login memuat ulang tanpa henti sehingga
        // form login tak pernah bisa dipakai.
        if (!skipAuthRedirect) {
          window.location.href = '/login';
        }
        throw new Error('Session expired');
      }
    }

    // Handle non-2xx responses
    if (!response.ok) {
      const error: ApiError = await response.json();
      throw new Error(error.error.message || 'Request failed');
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return undefined as T;
    }

    return response.json();
  }

  // Convenience methods
  async get<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  async post<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async patch<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async put<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async delete<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }

  /**
   * Unduh file (misal CSV export) dengan header Authorization
   */
  async downloadFile(endpoint: string, filename: string): Promise<void> {
    const headers: Record<string, string> = {};
    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, { headers, credentials: 'include' });

    if (!response.ok) {
      let message = 'Gagal mengunduh file';
      try {
        const err: ApiError = await response.json();
        message = err.error.message || message;
      } catch {
        // ignore parse error
      }
      throw new Error(message);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /**
   * Penanda sesi: cookie CSRF (non-HttpOnly) ada bila sepasang cookie sesi pernah diset.
   * Dipakai bootstrap untuk melewati percobaan refresh saat anonim (menghindari trafik
   * dan 403 yang sia-sia).
   */
  hasSessionHint(): boolean {
    return this.getCsrfToken() !== '';
  }

  private getCsrfToken(): string {
    const prefix = 'sajiin_csrf=';
    return document.cookie.split('; ').find((cookie) => cookie.startsWith(prefix))?.slice(prefix.length) || '';
  }
}

export const apiClient = new ApiClient();
