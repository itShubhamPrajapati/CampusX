import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let authBridge = {
  getAccessToken: () => null,
  refreshAccessToken: async () => null,
  onAuthFailure: () => {},
};

let activeRefreshPromise = null;

export function configureApiAuth(bridge) {
  authBridge = { ...authBridge, ...bridge };
}

const SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/firebase/register',
  '/auth/refresh',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/forgot-password',
  '/auth/reset-password',
];

function shouldAttemptRefresh(config) {
  const url = config?.url || '';
  return !SKIP_REFRESH_PATHS.some((path) => url.includes(path));
}

api.interceptors.request.use((config) => {
  const token = authBridge.getAccessToken?.();
  if (token && !config.headers?.Authorization) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function parseRetryAfterSeconds(headerValue) {
  if (!headerValue) return null;
  const numeric = Number(headerValue);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.ceil(numeric);
  }
  const targetMs = Date.parse(String(headerValue));
  if (Number.isFinite(targetMs)) {
    return Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
  }
  return null;
}

function normalizeApiError(error) {
  const retryAfterHeader =
    error.response?.headers?.['retry-after'] ?? error.response?.headers?.['Retry-After'];
  return {
    status: error.response?.status ?? 0,
    message:
      error.response?.data?.message ||
      error.message ||
      'Unable to reach CampusX API server.',
    code: error.response?.data?.code || 'NETWORK_ERROR',
    errors: error.response?.data?.errors ?? null,
    retryAfterSeconds: parseRetryAfterSeconds(retryAfterHeader),
  };
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      error.response?.data?.code !== 'FIREBASE_ACCOUNT_NOT_LINKED' &&
      shouldAttemptRefresh(originalRequest)
    ) {
      originalRequest._retry = true;

      try {
        if (!activeRefreshPromise) {
          activeRefreshPromise = authBridge.refreshAccessToken().finally(() => {
            activeRefreshPromise = null;
          });
        }

        const newAccessToken = await activeRefreshPromise;
        if (newAccessToken) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          return api(originalRequest);
        }
      } catch {
        authBridge.onAuthFailure?.();
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);
