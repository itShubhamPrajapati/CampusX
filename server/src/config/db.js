import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_MAP = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let lifecycleListenersAttached = false;

function ensureDbLifecycleListeners() {
  if (lifecycleListenersAttached) return;
  lifecycleListenersAttached = true;

  mongoose.connection.on('disconnected', () => {
    if (env.NODE_ENV !== 'test') {
      console.warn('[DB] MongoDB connection disconnected.');
    }
  });

  mongoose.connection.on('reconnected', () => {
    if (env.NODE_ENV !== 'test') {
      console.info('[DB] MongoDB connection reconnected.');
    }
  });

  mongoose.connection.on('error', (err) => {
    if (env.NODE_ENV !== 'test') {
      console.error('[DB] Operational MongoDB connection error:', err?.message || 'unknown error');
    }
  });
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
    message: isReady
      ? 'MongoDB connection is active.'
      : `MongoDB connection is currently ${state}.`,
  };
}

/**
 * Attempts to connect to MongoDB when MONGODB_URI is configured.
 * During Phase 1, the API can still boot without a database, and readiness
 * endpoints will honestly report the database as unavailable.
 */
export async function connectDatabase() {
  if (!env.MONGODB_URI) {
    console.warn(
      '[DB] MONGODB_URI is not set in server/.env. Starting API without database; /api/v1/health/ready will report HTTP 503.'
    );
    return { connected: false, reason: 'unconfigured' };
  }

  try {
    ensureDbLifecycleListeners();
    await mongoose.connect(env.MONGODB_URI, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 10000,
      heartbeatFrequencyMS: 10000,
    });
    console.info(`[DB] Connected to MongoDB (${mongoose.connection.host})`);
    return { connected: true };
  } catch (error) {
    console.error(`[DB] Failed to connect to MongoDB: ${error.message}`);
    return { connected: false, reason: 'connection_error', error: error.message };
  }
}

/**
 * Gracefully closes the Mongoose connection if open.
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.info('[DB] MongoDB connection closed.');
  }
}

