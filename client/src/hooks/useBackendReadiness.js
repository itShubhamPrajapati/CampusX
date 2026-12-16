import { useContext } from 'react';
import { BackendReadinessContext } from '../context/backendReadinessContextValue.js';

const FALLBACK_READINESS = {
  hasProvider: false,
  status: 'ready',
  isReady: true,
  isChecking: false,
  isWaking: false,
  isUnavailable: false,
  statusCode: 200,
  payload: null,
  retryAfterSeconds: null,
  lastCheckedAt: null,
  attempts: 0,
  retryReadiness: async () => ({ ready: true, statusCode: 200 }),
  ensureReady: async () => ({ ready: true, statusCode: 200 }),
};

export function useBackendReadiness() {
  const ctx = useContext(BackendReadinessContext);
  return ctx ?? FALLBACK_READINESS;
}
