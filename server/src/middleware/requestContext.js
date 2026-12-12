import crypto from 'node:crypto';

/**
 * Attaches a sanitized correlation ID to every HTTP request and response header
 * (`X-Request-Id`) so logs and client support references correlate cleanly without
 * exposing internal stack traces or secrets.
 */
export function attachRequestContext(req, res, next) {
  const incoming = req.get('x-request-id');
  const validIncoming =
    typeof incoming === 'string' && /^[A-Za-z0-9._-]{8,64}$/.test(incoming.trim())
      ? incoming.trim()
      : null;

  req.requestId = validIncoming || crypto.randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
}
