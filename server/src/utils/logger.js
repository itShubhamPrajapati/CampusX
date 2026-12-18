import { env } from '../config/env.js';

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'resettoken',
  'reseturl',
  'otp',
  'otphash',
  'secret',
  'apikey',
  'api_key',
  'resendapikey',
  'resend_api_key',
  'firebaseprivatekey',
  'firebase_private_key',
  'firebaseuid',
  'idtoken',
  'smtppass',
  'smtp_pass',
  'authorization',
  'cookie',
  'set-cookie',
  'razorpay_signature',
  'x-razorpay-signature',
  'key_secret',
  'webhooksecret',
  'email',
  'to',
  'recipient',
  'fullname',
  'html',
  'text',
  'body',
  'subject',
  'studentid',
  'mfachallengetoken',
  'recoverycodes',
  'otpauthuri',
]);

export function maskEmailAddress(email) {
  const normalized = String(email || '').trim().toLowerCase();
  const atIndex = normalized.indexOf('@');
  if (atIndex <= 0) return '[REDACTED_EMAIL]';
  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  if (!domain) return '[REDACTED_EMAIL]';
  const visible = local.length > 1 ? local[0] : '*';
  return `${visible}***@${domain}`;
}

function sanitizeLogString(str) {
  return String(str)
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\bre_[A-Za-z0-9_]{8,}\b/g, '[REDACTED_API_KEY]')
    .replace(/([?&]token=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, (match) => maskEmailAddress(match));
}

export function redactSensitiveData(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizeLogString(value);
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
