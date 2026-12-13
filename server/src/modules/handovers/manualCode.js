import crypto from 'node:crypto';
import { env } from '../../config/env.js';

// Unambiguous uppercase alphanumeric alphabet excluding O, 0, I, L, and 1.
export const MANUAL_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const MANUAL_CODE_LENGTH = 10;
export const MANUAL_CODE_MAX_ATTEMPTS = 5;

const MANUAL_CODE_REGEX = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/;

function getManualCodeHmacKey() {
  return env.OTP_PEPPER || env.JWT_ACCESS_SECRET || 'campusx-dev-handover-hmac-key';
}

export function generateShortManualCode() {
  let compact = '';
  for (let i = 0; i < MANUAL_CODE_LENGTH; i += 1) {
    const idx = crypto.randomInt(0, MANUAL_CODE_ALPHABET.length);
    compact += MANUAL_CODE_ALPHABET[idx];
  }
  return {
    compactCode: compact,
    displayCode: `${compact.slice(0, 5)}-${compact.slice(5)}`,
  };
}

export function normalizeManualCodeInput(rawInput) {
  const compactCode = String(rawInput || '')
    .trim()
    .replace(/[\s-]+/g, '')
    .toUpperCase();

  return {
    compactCode,
    isValidFormat: MANUAL_CODE_REGEX.test(compactCode),
  };
}

export function isShortManualCodeAttempt(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed || trimmed.startsWith('CAMPUSX:')) {
    return false;
  }
  // Full 256-bit base64url QR fallback tokens are 43 chars; short manual codes are 10 chars (11 with hyphen).
  return trimmed.length < 24;
}

export function computeManualCodeHash({
  bookingId,
  type,
  expectedConsumerId,
  collegeId,
  compactCode,
}) {
  const payload = `handover-manual:${String(bookingId)}:${type}:${String(expectedConsumerId)}:${String(collegeId)}:${compactCode}`;
  return crypto.createHmac('sha256', getManualCodeHmacKey()).update(payload).digest('hex');
}

export function timingSafeEqualHex(hexA, hexB) {
  if (!hexA || !hexB || typeof hexA !== 'string' || typeof hexB !== 'string') {
    return false;
  }
  const bufA = Buffer.from(hexA, 'hex');
  const bufB = Buffer.from(hexB, 'hex');
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
