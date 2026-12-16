import { api } from './api.js';

export async function fetchApiHealth(options = {}) {
  const response = await api.get('/health', {
    signal: options?.signal,
    timeout: options?.timeoutMs ?? 20000,
  });
  return response.data;
}

export async function fetchApiReadiness(options = {}) {
  try {
    const response = await api.get('/health/ready', {
      signal: options?.signal,
      timeout: options?.timeoutMs ?? 20000,
    });
    return {
      ready: true,
      statusCode: response.status,
      retryAfterSeconds: null,
      payload: response.data,
    };
  } catch (error) {
    return {
      ready: false,
      statusCode: error.status ?? 503,
      retryAfterSeconds: error.retryAfterSeconds ?? null,
      payload: error,
    };
  }
}
