import { api } from './api.js';

export async function fetchApiHealth() {
  const response = await api.get('/health');
  return response.data;
}

export async function fetchApiReadiness() {
  try {
    const response = await api.get('/health/ready');
    return {
      ready: true,
      statusCode: response.status,
      payload: response.data,
    };
  } catch (error) {
    return {
      ready: false,
      statusCode: error.status || 503,
      payload: error,
    };
  }
}

