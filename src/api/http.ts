import { apiPaths, getApiUrl } from './config';

let accessToken: string | null = null;
let adminId: string | null = null;
let adminGeneration = 0;
let renewing: Promise<void> | null = null;
export function setAccessToken(token: string | null, admin: string | null = null) {
  adminGeneration++;
  adminId = admin;
  accessToken = token;
}

export async function endAdminSession() {
  setAccessToken(null);
  await renewing?.catch(() => {});
  await apiRequest(apiPaths.adminLogout, { method:'POST' });
}

function renewAdmin() {
  if (!renewing) {
    const version = adminGeneration;
    renewing = apiRequest<unknown>(apiPaths.adminRefresh, {method:'POST'}).then(raw => {
      const data = unwrap<any>(raw);
      if (version !== adminGeneration) return;
      if (!adminId || data?.publicId !== adminId || data?.roles?.length !== 1 ||
          data.roles[0] !== 'SUPER_ADMIN' || typeof data.accessToken !== 'string' || !data.accessToken) {
        throw new ApiError('Please sign in again.', 401);
      }
      accessToken = data.accessToken;
    }).finally(() => { renewing = null; });
  }
  return renewing;
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body?: unknown) {
    super(message); this.name = 'ApiError'; this.status = status; this.body = body;
  }
}

function errorMessage(path: string, status: number, detail: unknown) {
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  if (status >= 500) return 'The service is temporarily unavailable. Please check your activity before trying again.';
  if (path.endsWith('/auth/mfa/verify')) return 'The code is invalid or expired. Try a new code or restart sign-in.';
  if (path.endsWith('/auth/login') && [400,401,403].includes(status)) return 'Check your mobile number and password and try again.';
  if (status === 401) return 'Your session expired. Please sign in again.';
  if (status === 403) return 'You don’t have permission for this action.';
  if (typeof detail === 'string' && detail.length <= 240 && detail.trim() &&
      !/token|bearer|jwt|secret|exception|stacktrace|\bSQL|eyJ[\w-]+\.|[<>]|[\r\n]/i.test(detail)) return detail;
  return 'We couldn’t complete this request. Please check your details and try again.';
}

export function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  return send<T>(path, options, false);
}

async function send<T>(path: string, options: RequestInit, retried: boolean): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) headers.set('Content-Type', 'application/json');
  const authAction = /^\/api\/v1\/(admin\/)?auth\//.test(path) && path !== '/api/v1/auth/logout-all';
  if (!['GET', 'HEAD'].includes((options.method || 'GET').toUpperCase())) headers.set('X-Nahealth-Request', '1');
  if (!authAction && accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const version = adminGeneration;
  const sent = accessToken;
  const adminCall = !authAction && path.startsWith('/api/v1/admin/');
  const url = getApiUrl(path);
  const response = await fetch(url, {
    ...options,
    headers,
    cache: 'no-store', redirect: 'error',
    credentials: 'include', // required for HttpOnly admin refresh cookies
  }).catch(err => {
    if (options.signal?.aborted || err?.name === 'AbortError') throw err;
    throw new ApiError('Connection interrupted. Check your internet connection and try again.', 0);
  });
  const raw = await response.text();
  if (adminCall && version !== adminGeneration) throw new ApiError('Session changed.',401);
  if (adminCall && response.status === 401 && sent) {
    const expire = () => {
      if (version === adminGeneration) window.dispatchEvent(new Event('admin-session-expired'));
    };
    if (!retried && adminId) {
      if (sent === accessToken) {
        try { await renewAdmin(); }
        catch (err) {
          if (err instanceof ApiError && [400,401,403].includes(err.status)) expire();
          throw err;
        }
      }
      if (version !== adminGeneration) throw new ApiError('Session changed.',401);
      if (['GET','HEAD'].includes((options.method || 'GET').toUpperCase())) return send<T>(path,options,true);
      // Never automatically repeat an administrative write.
      throw new ApiError('Session renewed. Review the current status before submitting again.',409);
    }
    if (sent === accessToken) expire();
  }
  let parsed: any = null;
  try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = raw; }
  if (!response.ok) {
    const message = errorMessage(path,response.status,parsed?.message || parsed?.error);
    throw new ApiError(message, response.status, parsed);
  }
  if (typeof parsed === 'string' && /^\s*</.test(parsed)) {
    throw new ApiError('The service returned an unexpected response. Please try again later.',502);
  }
  return parsed as T;
}

export function unwrap<T>(payload: any): T {
  if (payload && typeof payload === 'object' && 'data' in payload) return payload.data as T;
  return payload as T;
}
