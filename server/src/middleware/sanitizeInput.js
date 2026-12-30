const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value instanceof Date || Buffer.isBuffer(value) || value instanceof RegExp) return false;
  return true;
}

/**
 * Recursively strips MongoDB operator keys (`$...`), dotted keys, and prototype-pollution
 * keys from user-controlled objects/arrays without mutating raw Buffers or Dates.
 */
export function sanitizeNoSqlPayload(value) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNoSqlPayload(item));
  }

  if (!isPlainObject(value)) {
    return value;
  }

  const cleaned = {};
  for (const [key, entry] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
      continue;
    }
    cleaned[key] = sanitizeNoSqlPayload(entry);
  }
  return cleaned;
}

/**
 * Global Express middleware that strips NoSQL operator injection keys from parsed
 * request bodies, route parameters, and query strings.
 */
export function sanitizeInput(req, _res, next) {
  if (req.body && !Buffer.isBuffer(req.body)) {
    req.body = sanitizeNoSqlPayload(req.body);
  }

  if (req.params && typeof req.params === 'object') {
    const cleanParams = sanitizeNoSqlPayload(req.params);
    for (const key of Object.keys(req.params)) {
      if (!Object.hasOwn(cleanParams, key)) {
        delete req.params[key];
      } else {
        req.params[key] = cleanParams[key];
      }
    }
  }

  if (req.query && typeof req.query === 'object') {
    const cleanQuery = sanitizeNoSqlPayload(req.query);
    for (const key of Object.keys(req.query)) {
      if (!Object.hasOwn(cleanQuery, key)) {
        delete req.query[key];
      } else {
        req.query[key] = cleanQuery[key];
      }
    }
  }

  return next();
}
