import { createContext } from 'react';

export const READINESS_BACKOFF_STEPS_MS = [3000, 5000, 8000, 12000, 15000, 20000];
export const READINESS_MAX_WAIT_MS = 90_000;
export const READINESS_FALLBACK_POLL_MS = 90_000;

export const BackendReadinessContext = createContext(null);
