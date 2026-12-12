# CampusX Final Staging Baseline Report

**Branch:** `master`  
**Local Runtime Observed:** Node `v26.14.0`, npm `11.21.3` (target staging/CI runtime pinned to **`22.24.0`** with bounded engine range `>=22.12.0 <23`).  
**Working Tree Freeze Status:** Application code (`server/src/`, `client/src/`) and dependency lockfiles (`server/package-lock.json`, `client/package-lock.json`) are frozen on the verified baseline; only Node runtime alignment, deployment manifests, and release documentation were added/updated in this final pass.  
**Payment Policy:** `RAZORPAY_MODE=test` ONLY (live payments, payouts, and real escrow disabled).

---

## Baseline Component Matrix

Status values: `PASS` | `PARTIAL` | `FAIL` | `NOT APPLICABLE` | `DEFERRED`.

| Area | Implemented in Code | Automated Tests | Local Env Verified | Hosted Staging Verified | External Manual Config | Overall Status |
| --- | --- | --- | --- | --- | --- | --- |
| Node.js Runtime Pinning (`22.24.0`, `>=22.12.0 <23`) | PASS (`.nvmrc`, `render.yaml`, `ci.yml`, `engines`) | PASS (Node `v26.14.0`) | PASS (exact `22.24.0` not installed locally — CI/Render target pinned) | PARTIAL (pending Render/Vercel deploy) | Set Render `NODE_VERSION=22.24.0` & Vercel Node `22.x` | **PARTIAL** |
| Dependency Security (`mongoose@9.13.4`, `mongodb@7.9.1`, `zod@4.6.7`, `vitest@5.1.2`, `mongodb-memory-server@12.0.0`) | PASS | PASS | PASS (`0` vulns in both `--omit=dev` and full `npm audit`) | PARTIAL (pending `npm ci --omit=dev` deploy) | Enable CI audit enforcement | **PASS** |
| Authentication, Refresh Rotation, College Domain Allowlist & Auth Audit | PASS | PASS (`auth.test.js`, `securityHardening.test.js`) | PASS (no public gmail/outlook auto-trust; manual fallback intact) | PARTIAL | Configure real institutional domains & SMTP | **PARTIAL** |
| Optional Admin TOTP MFA & Single-Use Recovery | PASS | PASS (`securityHardening.test.js`) | PARTIAL (`admins: 1, mfaAdmins: 0` in dev DB) | PARTIAL | Enroll staging admins via `/admin/settings` | **PARTIAL** |
| Rental Marketplace, Concurrency & QR Handover | PASS | PASS (`rentals.test.js`, `bookings.test.js`, `handoversDisputes.test.js`) | — | PARTIAL | Run staging E2E walkthrough | **PARTIAL** |
| Razorpay TEST MODE Checkout & Webhook Replay Guard | PASS | PASS (`razorpayPayments.test.js`) | PARTIAL (`razorpay` test mode in `.env`) | PARTIAL | Register staging webhook URL & run test checkout | **PARTIAL** |
| Private S3/R2 Object Storage & Signed URLs (`120s`) | PASS (`s3Private.provider.js`) | PASS (`securityHardening.test.js` mocked client) | PASS (`local` dev active; `501` fail-closed in prod without S3) | PARTIAL | Provision private S3/R2 bucket & test live download | **PARTIAL** |
| CORS, CSRF `Origin`, Cookies, Headers & `trust proxy` | PASS (`app.js`, `csrfOrigin.js`, `vercel.json`) | PASS (`securityHardening.test.js`) | PARTIAL (`dev` `http://localhost:5173`, `cookieSecure=false`) | PARTIAL | Verify browser cookies/CORS on Render + Vercel URLs | **PARTIAL** |
| MongoDB Atlas Separation, Migrations & Backup Restore | PASS (`db.js`, `runMigrations.js`, `SchemaMigration`) | PASS (`securityHardening.test.js`) | PARTIAL (dev dry-run ran earlier; Atlas IP allowlist active) | PARTIAL | Provision staging Atlas DB, run dry-run & isolated restore drill | **PARTIAL** |
| Structured Logging, Secret Redaction & Health Endpoints | PASS (`logger.js`, `health.controller.js`) | PASS (`health.test.js`) | PASS (`/health` `200`, `/health/ready` `503` when DB disconnected, zero secrets) | PARTIAL | Configure Render log sink & uptime alerts | **PARTIAL** |
| Redis, CDN Edge Cache, WAF, Malware AV Scanner, Live Payments | NOT APPLICABLE / DEFERRED | — | — | — | Excluded from college staging scope | **DEFERRED** |
