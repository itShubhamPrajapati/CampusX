# CampusX Production & Demo Readiness Report

**Application:** CampusX — *Rent. Share. Earn. Connect.*  
**Scope:** Security, Reliability, Data Integrity & Operational Readiness Assessment  
**Checkout Mode:** Razorpay Standard Checkout in **TEST MODE ONLY** (`RAZORPAY_MODE=test`)

---

## 1. Operational Controls Implemented & Verified

### Health & Readiness Endpoints (`server/src/modules/health/health.routes.js`)
- `GET /api/v1/health` — Basic process liveness response.
- `GET /api/v1/health/ready` — Database connection & replica-set readiness probe for load balancers/monitoring.

### Database Resilience (`server/src/config/db.js`)
- Configured explicit Mongoose pool & timeouts:
  - `maxPoolSize: 20`
  - `minPoolSize: 2`
  - `serverSelectionTimeoutMS: 10000`
  - `socketTimeoutMS: 45000`
  - `connectTimeoutMS: 10000`
  - `heartbeatFrequencyMS: 10000`

### Server Timeouts & Graceful Shutdown (`server/src/server.js`)
- Configured Node HTTP server timeouts (`requestTimeout: 30000`, `headersTimeout: 35000`, `keepAliveTimeout: 65000`).
- Implemented double-signal guarded shutdown (`SIGINT`, `SIGTERM`) with a 10-second hard timeout (`server.close`, `closeIdleConnections`, expiry jobs stopped, Socket.io closed, MongoDB disconnected).
- Registered `unhandledRejection` and `uncaughtException` handlers emitting redacted structured fatal logs before exiting safely.

### Structured Logging & Redaction (`server/src/utils/logger.js`)
- JSON logs emitted with timestamps, level, `requestId`, method/path/status/duration, and recursive `redactSensitiveData` masking keys matching `password`, `token`, `secret`, `authorization`, `cookie`, `otp`, `key`, `signature`, or `mongodb+srv://...` URIs.
- Wired into `server/src/app.js` request lifecycle and `server/src/middleware/errorHandler.js`.

### Background Expiry & Realtime Memory Hygiene
- `bookingExpiry.service.js` and `serviceOrderExpiry.service.js` isolate per-candidate failures in `try/catch` blocks so one failing document cannot abort remaining expiries.
- `server/src/realtime/socket.js` removes disconnected sockets from the `messageRateWindow` sliding-window map on `disconnect`.

---

## 2. Explicit Scope Boundaries & Known Limitations

1. **Razorpay Test Mode Only:**
   - `server/src/config/env.js` explicitly enforces `RAZORPAY_MODE=test` when `PAYMENT_PROVIDER=razorpay`, rejects live-mode attempts, and blocks `RAZORPAY_MODE=test` if `APP_ENV=production` is set without replacing the Phase 9/10 payment setup. No real money, payouts, or escrow occur.
2. **Private File Storage Constraint in `APP_ENV=production`:**
   - Dispute evidence and service delivery files currently write to local private disk in `development` / `staging` (`local.provider.js`) and fail closed (`501`) in `APP_ENV=production`, while `IMAGE_STORAGE_PROVIDER=local` is rejected in `APP_ENV=production` (`env.js`). Full multi-instance production deployment requires wiring a private cloud bucket (e.g., S3/R2/signed Cloudinary) for private deliverables and evidence.
3. **No Automated Malware Scanning:**
   - Uploaded files undergo extension, MIME, size, and binary magic-byte inspection (`storage.service.js`), which stops masqueraded executables/scripts, but virus scanning (e.g., ClamAV) is not bundled.
4. **Admin MFA (`DEFERRED`):**
   - Admin 2FA/TOTP was intentionally deferred so single-session college demonstration admins are not locked out without enrollment/recovery tooling.
5. **Infrastructure Deferred Until Scale (`DEFERRED UNTIL SCALE`):**
   - Redis rate-limit/socket backplane, CDN edge caching, API Gateway, MongoDB read replicas, dedicated job queues (BullMQ/SQS), and OpenTelemetry distributed tracing are intentionally deferred for single-instance college deployment.
6. **External Live Probes Not Automated in Offline Tests:**
   - Server security & integration tests run against `MongoMemoryReplSet` with mocked/test-mode Razorpay flows; live TLS certificates, Render cold-start latency, and Atlas continuous backup retention must be checked on the deployed hosts before faculty presentation.
