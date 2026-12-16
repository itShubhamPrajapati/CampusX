import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchApiReadiness } from '../services/healthService.js';
import {
  BackendReadinessContext,
  READINESS_BACKOFF_STEPS_MS,
  READINESS_FALLBACK_POLL_MS,
  READINESS_MAX_WAIT_MS,
} from './backendReadinessContextValue.js';

function isTransientFailure(statusCode) {
  return statusCode === 0 || statusCode === 408 || statusCode === 429 || statusCode >= 500;
}

export function BackendReadinessProvider({
  children,
  maxWaitMs = READINESS_MAX_WAIT_MS,
  backoffStepsMs = READINESS_BACKOFF_STEPS_MS,
  fallbackIntervalMs = READINESS_FALLBACK_POLL_MS,
}) {
  const [state, setState] = useState({
    status: 'checking', // 'checking' | 'waking' | 'ready' | 'unavailable'
    statusCode: null,
    payload: null,
    retryAfterSeconds: null,
    lastCheckedAt: null,
    attempts: 0,
  });

  const statusRef = useRef('checking');
  const statusCodeRef = useRef(503);
  const lastCheckedAtRef = useRef(0);
  const inFlightPromiseRef = useRef(null);
  const wakeStartedAtRef = useRef(0);
  const attemptIndexRef = useRef(0);
  const retryTimerRef = useRef(null);
  const fallbackTimerRef = useRef(null);
  const waitersRef = useRef([]);
  const mountedRef = useRef(true);

  const clearTimers = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const resolveWaiters = useCallback((result) => {
    if (waitersRef.current.length === 0) return;
    const pending = waitersRef.current.splice(0, waitersRef.current.length);
    for (const resolve of pending) {
      resolve(result);
    }
  }, []);

  const isTabVisible = useCallback(() => {
    if (typeof document === 'undefined') return true;
    return document.visibilityState !== 'hidden';
  }, []);

  const scheduleFallbackCheckRef = useRef(() => {});
  const runProbeRef = useRef(async () => ({ ready: false }));

  const scheduleRetry = useCallback(
    (retryAfterSeconds) => {
      if (!mountedRef.current || !isTabVisible()) return;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }

      const elapsed = Date.now() - wakeStartedAtRef.current;
      const remaining = maxWaitMs - elapsed;
      if (remaining <= 0) {
        statusRef.current = 'unavailable';
        setState((prev) => ({ ...prev, status: 'unavailable' }));
        resolveWaiters({ ready: false, statusCode: 503 });
        return;
      }

      const stepDelay =
        backoffStepsMs[Math.min(attemptIndexRef.current, backoffStepsMs.length - 1)] ?? 15000;
      const retryAfterMs =
        typeof retryAfterSeconds === 'number' && retryAfterSeconds > 0
          ? retryAfterSeconds * 1000
          : 0;
      const delayMs = Math.min(Math.max(stepDelay, retryAfterMs), remaining);
      attemptIndexRef.current += 1;

      retryTimerRef.current = setTimeout(() => {
        retryTimerRef.current = null;
        if (!mountedRef.current || !isTabVisible()) return;
        runProbeRef.current({ isWakeRetry: true });
      }, delayMs);
    },
    [backoffStepsMs, isTabVisible, maxWaitMs, resolveWaiters]
  );

  const scheduleFallbackCheck = useCallback(() => {
    if (!mountedRef.current || !isTabVisible() || fallbackIntervalMs <= 0) return;
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
    }
    fallbackTimerRef.current = setTimeout(() => {
      fallbackTimerRef.current = null;
      if (!mountedRef.current || !isTabVisible()) return;
      runProbeRef.current({ isFallback: true });
    }, fallbackIntervalMs);
  }, [fallbackIntervalMs, isTabVisible]);

  scheduleFallbackCheckRef.current = scheduleFallbackCheck;

  const runProbe = useCallback(
    async ({ isWakeRetry = false, isFallback = false } = {}) => {
      if (inFlightPromiseRef.current) {
        return inFlightPromiseRef.current;
      }

      if (!isWakeRetry && !isFallback) {
        wakeStartedAtRef.current = Date.now();
        attemptIndexRef.current = 0;
        clearTimers();
        if (statusRef.current !== 'ready') {
          statusRef.current = 'checking';
          setState((prev) => ({ ...prev, status: 'checking' }));
        }
      }

      const promise = (async () => {
        try {
          const result = await fetchApiReadiness();
          if (!mountedRef.current) return result;

          const now = Date.now();
          lastCheckedAtRef.current = now;

          if (result?.ready) {
            statusRef.current = 'ready';
            statusCodeRef.current = result.statusCode || 200;
            attemptIndexRef.current = 0;
            clearTimers();
            setState((prev) => ({
              status: 'ready',
              statusCode: result.statusCode || 200,
              payload: result.payload ?? null,
              retryAfterSeconds: null,
              lastCheckedAt: now,
              attempts: prev.attempts + 1,
            }));
            resolveWaiters(result);
            scheduleFallbackCheckRef.current();
            return result;
          }

          const statusCode = result?.statusCode ?? 503;
          statusCodeRef.current = statusCode;
          const retryAfterSeconds = result?.retryAfterSeconds ?? null;

          if (!isTransientFailure(statusCode)) {
            statusRef.current = 'unavailable';
            clearTimers();
            setState((prev) => ({
              status: 'unavailable',
              statusCode,
              payload: result?.payload ?? null,
              retryAfterSeconds,
              lastCheckedAt: now,
              attempts: prev.attempts + 1,
            }));
            resolveWaiters(result);
            return result;
          }

          if (isFallback && !wakeStartedAtRef.current) {
            wakeStartedAtRef.current = now;
            attemptIndexRef.current = 0;
          }

          const elapsed = now - (wakeStartedAtRef.current || now);
          if (elapsed >= maxWaitMs) {
            statusRef.current = 'unavailable';
            clearTimers();
            setState((prev) => ({
              status: 'unavailable',
              statusCode,
              payload: result?.payload ?? null,
              retryAfterSeconds,
              lastCheckedAt: now,
              attempts: prev.attempts + 1,
            }));
            resolveWaiters(result);
            return result;
          }

          statusRef.current = 'waking';
          setState((prev) => ({
            status: 'waking',
            statusCode,
            payload: result?.payload ?? null,
            retryAfterSeconds,
            lastCheckedAt: now,
            attempts: prev.attempts + 1,
          }));
          scheduleRetry(retryAfterSeconds);
          return result;
        } finally {
          inFlightPromiseRef.current = null;
        }
      })();

      inFlightPromiseRef.current = promise;
      return promise;
    },
    [clearTimers, maxWaitMs, resolveWaiters, scheduleRetry]
  );

  runProbeRef.current = runProbe;

  const retryReadiness = useCallback(() => {
    wakeStartedAtRef.current = Date.now();
    attemptIndexRef.current = 0;
    clearTimers();
    return runProbe({ isWakeRetry: false });
  }, [clearTimers, runProbe]);

  const ensureReady = useCallback(() => {
    if (statusRef.current === 'ready') {
      return Promise.resolve({ ready: true, statusCode: 200 });
    }
    if (statusRef.current === 'unavailable') {
      return Promise.resolve({ ready: false, statusCode: statusCodeRef.current ?? 503 });
    }
    return new Promise((resolve) => {
      waitersRef.current.push(resolve);
      if (!inFlightPromiseRef.current && !retryTimerRef.current) {
        runProbe();
      }
    });
  }, [runProbe]);

  useEffect(() => {
    mountedRef.current = true;
    runProbe();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearTimers();
        return;
      }

      const currentStatus = statusRef.current;
      const stale =
        !lastCheckedAtRef.current || Date.now() - lastCheckedAtRef.current >= fallbackIntervalMs;

      if (currentStatus === 'waking' || currentStatus === 'checking') {
        runProbe({ isWakeRetry: true });
      } else if (currentStatus === 'unavailable') {
        retryReadiness();
      } else if (stale) {
        runProbe({ isFallback: true });
      } else {
        scheduleFallbackCheck();
      }
    };

    const handleOnline = () => {
      if (!isTabVisible()) return;
      if (statusRef.current === 'unavailable') {
        retryReadiness();
      } else if (statusRef.current !== 'ready') {
        runProbe({ isWakeRetry: true });
      } else if (
        !lastCheckedAtRef.current ||
        Date.now() - lastCheckedAtRef.current >= 15000
      ) {
        runProbe({ isFallback: true });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      mountedRef.current = false;
      clearTimers();
      resolveWaiters({ ready: false, statusCode: 503 });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [clearTimers, fallbackIntervalMs, isTabVisible, resolveWaiters, retryReadiness, runProbe, scheduleFallbackCheck]);

  const value = useMemo(
    () => ({
      hasProvider: true,
      status: state.status,
      isReady: state.status === 'ready',
      isChecking: state.status === 'checking',
      isWaking: state.status === 'waking',
      isUnavailable: state.status === 'unavailable',
      statusCode: state.statusCode,
      payload: state.payload,
      retryAfterSeconds: state.retryAfterSeconds,
      lastCheckedAt: state.lastCheckedAt,
      attempts: state.attempts,
      retryReadiness,
      ensureReady,
    }),
    [state, retryReadiness, ensureReady]
  );

  return (
    <BackendReadinessContext.Provider value={value}>{children}</BackendReadinessContext.Provider>
  );
}
