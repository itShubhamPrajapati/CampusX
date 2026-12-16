import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_MAP = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const STARTUP_RETRY_DELAYS_MS = [2000, 4000, 8000, 15000, 30000];

let lifecycleListenersAttached = false;
let activeConnectPromise = null;
let reconnectTimer = null;
let reconnectAttempt = 0;
let lastConnectDurationMs = null;
let lastErrorLogAt = 0;

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function logThrottledError(message) {
  if (env.NODE_ENV === 'test') return;
  const now = Date.now();
  if (now - lastErrorLogAt >= 15000) {
    lastErrorLogAt = now;
    console.error(message);
  }
}

function ensureDbLifecycleListeners() {
  if (lifecycleListenersAttached) return;
  lifecycleListenersAttached = true;

  mongoose.connection.on('disconnected', () => {
    if (env.NODE_ENV !== 'test') {
      console.warn('[DB] MongoDB connection disconnected.');
    }
  });

  mongoose.connection.on('reconnected', () => {
    reconnectAttempt = 0;
    clearReconnectTimer();
    if (env.NODE_ENV !== 'test') {
      console.info('[DB] MongoDB connection reconnected.');
    }
  });

  mongoose.connection.on('error', (err) => {
    logThrottledError(`[DB] Operational MongoDB connection error: ${err?.message || 'unknown error'}`);
  });
}

function scheduleStartupRetry() {
  if (env.NODE_ENV === 'test' || !env.MONGODB_URI || reconnectTimer) {
    return;
  }
  if (reconnectAttempt >= STARTUP_RETRY_DELAYS_MS.length) {
    return;
  }
  const delayMs = STARTUP_RETRY_DELAYS_MS[reconnectAttempt];
  reconnectAttempt += 1;

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (mongoose.connection.readyState === 1) return;
    connectDatabase().catch(() => {
      // Errors are handled & logged inside connectDatabase()
    });
  }, delayMs);

  if (typeof reconnectTimer.unref === 'function') {
    reconnectTimer.unref();
  }
}

/**
 * Returns the honest MongoDB connection status without leaking credentials.
 */
export function getDatabaseStatus() {
  if (!env.MONGODB_URI) {
    return {
      configured: false,
      state: 'unconfigured',
      isReady: false,
      message:
        'MONGODB_URI is not configured. Add your MongoDB Atlas URI in server/.env to enable database readiness.',
    };
  }

  const readyState = mongoose.connection.readyState;
  const state = READY_STATE_MAP[readyState] ?? 'unknown';
  const isReady = readyState === 1;

  return {
    configured: true,
    state,
    isReady,
    connectDurationMs: isReady ? lastConnectDurationMs : null,
    message: isReady
      ? 'MongoDB connection is active.'
      : `MongoDB connection is currently ${state}.`,
  };
}

/**
 * Connects to MongoDB once via a single-flight promise, with small free-tier pool limits
 * and bounded startup retries if Atlas M0 transiently rejects during container cold start.
 */
export async function connectDatabase() {
  if (!env.MONGODB_URI) {
    console.warn(
      '[DB] MONGODB_URI is not set in server/.env. Starting API without database; /api/v1/health/ready will report HTTP 503.'
    );
    return { connected: false, reason: 'unconfigured' };
  }

  if (mongoose.connection.readyState === 1) {
    return { connected: true, durationMs: lastConnectDurationMs ?? 0 };
  }

  if (activeConnectPromise) {
    return activeConnectPromise;
  }

  activeConnectPromise = (async () => {
    const startedAt = Date.now();
    try {
      ensureDbLifecycleListeners();
      await mongoose.connect(env.MONGODB_URI, {
        maxPoolSize: 10,
        minPoolSize: 1,
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        connectTimeoutMS: 10000,
        heartbeatFrequencyMS: 10000,
      });
      lastConnectDurationMs = Date.now() - startedAt;
      reconnectAttempt = 0;
      clearReconnectTimer();
      console.info(`[DB] Connected to MongoDB (${mongoose.connection.host}) in ${lastConnectDurationMs}ms`);
      return { connected: true, durationMs: lastConnectDurationMs };
    } catch (error) {
      logThrottledError(`[DB] Failed to connect to MongoDB: ${error.message}`);
      scheduleStartupRetry();
      return { connected: false, reason: 'connection_error', error: error.message };
    } finally {
      activeConnectPromise = null;
    }
  })();

  return activeConnectPromise;
}

/**
 * Gracefully closes the Mongoose connection if open and stops pending retry timers.
 */
export async function disconnectDatabase() {
  clearReconnectTimer();
  reconnectAttempt = 0;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    lastConnectDurationMs = null;
    console.info('[DB] MongoDB connection closed.');
  }
}
