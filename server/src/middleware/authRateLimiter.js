import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export function createAuthLimiter({ windowMs, limit, message, skip, keyGenerator }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    skip: skip || (() => env.NODE_ENV === 'test'),
    handler: (req, res) => {
      const resetSeconds = req.rateLimit?.resetTime
        ? Math.max(1, Math.ceil((new Date(req.rateLimit.resetTime).getTime() - Date.now()) / 1000))
        : Math.max(1, Math.ceil(windowMs / 1000));
      res.set('Retry-After', String(resetSeconds));
      res.status(429).json({
        success: false,
        message,
        code: 'RATE_LIMIT_EXCEEDED',
        errors: {
          retryAfterSeconds: resetSeconds,
        },
      });
    },
  });
}

export const registerLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 10 : 40,
  message: 'Too many registration attempts. Please try again in 15 minutes.',
});

export const loginLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 15 : 60,
  message: 'Too many login attempts. Please try again in 15 minutes.',
});

export const otpLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 10 : 40,
  message: 'Too many verification code requests. Please wait before trying again.',
});

export const passwordResetLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 10 : 40,
  message: 'Too many password reset requests. Please try again later.',
});

export const mfaLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 10 : 40,
  message: 'Too many two-factor verification attempts. Please wait before trying again.',
});

export const authGeneralLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 60 : 200,
  message: 'Too many authentication requests. Please try again shortly.',
});

export const rentalWriteLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 40 : 150,
  message: 'Too many marketplace write requests. Please slow down and try again.',
});

export const uploadLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 30 : 120,
  message: 'Too many file upload requests. Please slow down and try again.',
});

export const paymentLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 25 : 100,
  message: 'Too many payment requests. Please wait briefly before retrying.',
});

export const exportRateLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 20 : 100,
  message: 'Export rate limit exceeded. Please wait before generating another CSV export.',
});

export const handoverVerifyLimiter = createAuthLimiter({
  windowMs: 5 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 15 : 40,
  message:
    'Too many handover verification attempts. Please wait 5 minutes or regenerate the handover code.',
  keyGenerator: (req) => {
    const userId = req.user?.id || 'anon';
    const bookingId = req.body?.bookingId || 'global';
    return `handover:${userId}:${bookingId}:${req.path}`;
  },
});
