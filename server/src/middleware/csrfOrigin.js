import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

function parseOrigin(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    return new URL(rawUrl).origin;
  } catch {
    return '';
  }
}

/**
 * Verifies that browser-originated requests using HttpOnly refresh cookies originate
 * from a configured frontend origin or the server's own host origin.
 */
export function requireTrustedOrigin(req, _res, next) {
  const originHeader = req.get('origin');
  const refererHeader = req.get('referer');
  const callerOrigin = originHeader ? parseOrigin(originHeader) : parseOrigin(refererHeader);

  // Non-browser clients (e.g. curl/Supertest without Origin/Referer) do not trigger browser CSRF.
  // Any malformed Origin/Referer header on a browser-like request must fail closed.
  if (!originHeader && !refererHeader) {
    return next();
  }

  if (!callerOrigin) {
    return next(
      new ApiError(403, 'Untrusted request origin for cookie session.', 'CSRF_ORIGIN_MISMATCH')
    );
  }

  const hostHeader = req.get('host');
  const selfOrigin = hostHeader ? `${req.protocol}://${hostHeader}` : '';
  const allowed = env.ALLOWED_ORIGINS.includes(callerOrigin) || (selfOrigin && callerOrigin === selfOrigin);

  if (!allowed) {
    return next(
      new ApiError(403, 'Cross-site request origin is not permitted.', 'CSRF_ORIGIN_MISMATCH')
    );
  }

  return next();
}

/**
 * Prevents browsers and shared proxies from caching private authenticated or financial payloads.
 */
export function noStoreCache(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  return next();
}
