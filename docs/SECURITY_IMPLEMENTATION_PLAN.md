# CampusX Security Implementation Plan

This document records the staged implementation strategy used to harden CampusX without breaking Phase 1–11 API contracts, Razorpay Test Mode flows, or the monochrome UI.

---

## Stage A — Security Controls & Input Hygiene

1. **Global NoSQL & Prototype Pollution Sanitization**
   - File: `server/src/middleware/sanitizeInput.js`
   - Action: Strip `$`-prefixed keys, keys containing `.`, and `__proto__` / `constructor` / `prototype` recursively across `req.body`, `req.query`, and `req.params`.
   - Constraint: Mounted in `server/src/app.js` **after** JSON/urlencoded parsers and skipping `/api/v1/webhooks/razorpay` so raw webhook HMAC buffers remain untouched.
2. **Zod Output Persistence**
   - File: `server/src/middleware/validate.js`
   - Action: Persist `result.data` onto `req.body` (`validateBody`) and `req.params` (`validateParams`) so stripped/normalized fields reach controllers cleanly.
3. **HTTP Security Headers & Client Headers**
   - Files: `server/src/app.js`, `client/vercel.json`
   - Action: Disable `x-powered-by`, enforce explicit Helmet CSP (`checkout.razorpay.com`, `api.razorpay.com`, `lumberjack.razorpay.com`, `res.cloudinary.com`, WS/WSS), set `Referrer-Policy: strict-origin-when-cross-origin`, and add `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy` headers in `client/vercel.json`.
4. **Cookie CSRF Protection & Cache Prevention**
   - Files: `server/src/middleware/csrfOrigin.js`, `server/src/modules/auth/auth.routes.js`, `server/src/app.js`
   - Action: Require trusted `Origin` / `Referer` matching `env.ALLOWED_ORIGINS` (or matching `Host`) on cookie-based `/api/v1/auth/refresh` and `/api/v1/auth/logout`; attach `Cache-Control: no-store` on auth/financial/private API prefixes.
5. **Auth Hardening & Audit Trail**
   - Files: `server/src/modules/auth/auth.service.js`, `server/src/modules/users/user.validation.js`
   - Action: Reject `SUSPENDED` accounts in `resetPasswordWithToken`, restrict `profileImage` URLs to `http:` / `https:`, and write fail-safe `AuditLog` entries for login success/failure, blocked suspended login, refresh token reuse, logout, and password reset.

---

## Stage B — Authorization, College Isolation & Financial Integrity

1. **Fail-Closed College Scope Enforcement**
   - Files: `server/src/modules/rentals/rental.service.js`, `server/src/modules/users/user.service.js`, `server/src/modules/reviews/review.service.js`, `server/src/modules/handovers/handover.service.js`
   - Action: Reject missing `collegeId` or missing cross-college scope checks with explicit `403` errors (`COLLEGE_SCOPE_REQUIRED` / `CROSS_COLLEGE_ACCESS`) rather than leaking records across colleges or to unscoped accounts.
2. **Preserve Transactional Integrity & Razorpay Test Mode**
   - Constraint: Keep existing `MongoMemoryReplSet` / Atlas replica-set transactions, integer paise storage, append-only `DepositLedgerEntry`, and `RAZORPAY_MODE=test` restrictions in `server/src/config/env.js`.

---

## Stage C — Reliability, Migrations, CI & Dependency Hygiene

1. **Database Connection Pool & HTTP Timeouts**
   - Files: `server/src/config/db.js`, `server/src/server.js`, `server/src/realtime/socket.js`
   - Action: Explicit pool sizing (`maxPoolSize: 20`, `minPoolSize: 2`), socket/selection/heartbeat timeouts, Node HTTP timeouts (`requestTimeout: 30000`, `headersTimeout: 35000`, `keepAliveTimeout: 65000`), bounded 10s graceful shutdown, and socket rate-map cleanup on `disconnect`.
2. **Structured Logging & Redaction**
   - Files: `server/src/utils/logger.js`, `server/src/middleware/errorHandler.js`, `server/src/app.js`
   - Action: JSON operational logs with recursive secret/token redaction and `requestId` correlation.
3. **Batch Job Fault Isolation**
   - Files: `server/src/modules/bookings/bookingExpiry.service.js`, `server/src/modules/serviceOrders/serviceOrderExpiry.service.js`
   - Action: Wrap per-record expiry processing in `try/catch` so single-record errors are counted/logged without aborting the batch.
4. **Versioned Forward Migrations**
   - Files: `server/src/models/SchemaMigration.js`, `server/src/migrations/0001_verify_core_indexes_and_defaults.js`, `server/src/scripts/runMigrations.js`, `server/package.json`
   - Action: Track forward schema/default repairs via SHA-256 checksum ledger with `--dry-run` preview and idempotent `npm --prefix server run db:migrate`.
5. **CI & Non-Breaking Audit Fix**
   - Files: `.github/workflows/ci.yml`, `client/package-lock.json`
   - Action: Added GitHub Actions CI running lint, build, server/client tests, and audit reporting; ran non-breaking `npm --prefix client audit fix`.

---

## Stage D — Automated Security Regression Tests & Documentation

1. Added `server/tests/securityHardening.test.js` covering NoSQL/prototype stripping, login injection rejection, security headers, CSRF `Origin` checks, mass-assignment prevention, unsafe URL rejection, suspended password reset blocking, auth audit log recording, fail-closed college isolation/IDOR checks, and dry-run/idempotent migrations.
2. Documented operational runbooks, backup/recovery procedures, incident response, checklist status, and production readiness in `docs/`.
