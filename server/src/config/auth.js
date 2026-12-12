import { ApiError } from '../utils/ApiError.js';
import { env } from './env.js';

export const REFRESH_COOKIE_NAME = 'campusx_refresh_token';

export const AUTH_CONFIG = Object.freeze({
  bcryptRounds: env.NODE_ENV === 'test' ? 10 : 12,
  accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
  refreshTokenTtlMs: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  otpTtlMs: env.OTP_TTL_MINUTES * 60 * 1000,
  otpResendCooldownMs: env.OTP_RESEND_COOLDOWN_SECONDS * 1000,
  otpMaxAttempts: env.OTP_MAX_ATTEMPTS,
  passwordResetTtlMs: env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
});

export function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/v1/auth',
    maxAge: AUTH_CONFIG.refreshTokenTtlMs,
  };
}

export function getClearRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/v1/auth',
  };
}

export function assertAuthSecretsConfigured() {
  if (!env.JWT_ACCESS_SECRET || !env.OTP_PEPPER) {
    throw new ApiError(
      500,
      'Authentication secrets (JWT_ACCESS_SECRET, OTP_PEPPER) are not configured on the server.',
      'AUTH_CONFIG_ERROR'
    );
  }
}
