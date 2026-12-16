import { env } from '../config/env.js';

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'otp',
  'otphash',
  'secret',
  'authorization',
  'cookie',
  'set-cookie',
  'razorpay_signature',
  'x-razorpay-signature',
  'key_secret',
  'webhooksecret',
  'email',
  'studentid',
  'mfachallengetoken',
  'recoverycodes',
  'otpauthuri',
]);

export function redactSensitiveData(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => redactSensitiveData(item, depth + 1));
  if (typeof value !== 'object') return value;

  const safe = {};
  for (const [key, val] of Object.entries(value)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      safe[key] = '[REDACTED]';
    } else {
      safe[key] = redactSensitiveData(val, depth + 1);
    }
  }
  return safe;
}

export function logStructured(level, event, payload = {}) {
  if (env.NODE_ENV === 'test') return;
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...redactSensitiveData(payload),
  };

  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}
