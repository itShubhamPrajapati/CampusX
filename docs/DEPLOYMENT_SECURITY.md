# CampusX Deployment Security & Hosted Staging Architecture

This guide documents environment isolation, hosted Render + Vercel security controls, private S3/R2 storage configuration, Razorpay Test Mode webhooks, and what has been verified vs what requires live hosted verification.

---

## 1. Environment Separation & Observed Local Workspace State

Enforced at startup in `server/src/config/env.js`:
- **Staging (`APP_ENV=staging`, `NODE_ENV=production`):** Requires MongoDB Atlas `MONGODB_URI`, strong `JWT_ACCESS_SECRET` (`>= 32` chars), strong `OTP_PEPPER` (`>= 16` chars), exact `CLIENT_URL` origins (wildcards `*` forbidden), `COOKIE_SECURE=true` when `COOKIE_SAME_SITE=none`, `RAZORPAY_MODE=test` (`rzp_test_*`), and rejects `APP_ENV=development` combined with `NODE_ENV=production`.
- **Production (`APP_ENV=production`):** Rejects `MOCK_PAYMENTS_ENABLED=true`, `PAYMENT_PROVIDER=mock`, `RAZORPAY_MODE=test`, `MAIL_MODE=console`, and `IMAGE_STORAGE_PROVIDER=local`; `storage.service.js` also fails closed (`501 PRIVATE_FILE_STORE_REQUIRED`) unless `PRIVATE_STORAGE_PROVIDER=s3`.
- **Observed Workspace State (Local Dev):** `nodeEnv="development"`, `appEnv="development"`, `clientOrigins=["http://localhost:5173"]`, `cookieSecure=false`, `cookieSameSite="lax"`, `paymentProvider="razorpay"`, `razorpayMode="test"`, `imageStorageProvider="local"`, `privateStorageProvider="local"`, `hasS3Bucket=false`. No live Render/Vercel staging URLs are currently configured in repository manifests (`client/vercel.json` contains SPA headers + rewrites; no `render.yaml` exists).

---

## 2. Hosted Render & Vercel Verification Requirements & Topology

- **Domain & Cookie Topology (Part 7):** Same-site custom subdomains (`app.staging.<domain>` on Vercel + `api.staging.<domain>` on Render) are **strongly recommended** so refresh cookies remain first-party (`COOKIE_SAME_SITE=lax`, `COOKIE_SECURE=true`). If default separate domains (`*.vercel.app` + `*.onrender.com`) are used, `COOKIE_SAME_SITE=none` + `COOKIE_SECURE=true` is required, which can still be blocked by Safari ITP or browsers blocking third-party cookies—requiring live browser login/refresh/logout testing before demo sign-off.
- **Reverse Proxy & Trusted IP (`trust proxy`, Part 8):** `server/src/app.js` sets `app.set('trust proxy', 1)` strictly in `staging`/`production` (and keeps it disabled in `development`/`test`). On standard Render Web Services (`1` ingress TLS proxy hop), `1` ensures `req.ip` reads the Render-appended client IP while blocking client-forged `X-Forwarded-For` spoofing; if Cloudflare or an extra proxy sits in front of Render, adjust hops to `2`. Automated rate-limiter anti-spoofing tests pass in `securityHardening.test.js`.

| Control | Code / Manifest Verification (`PASS`) | Hosted Staging Verification Required |
| --- | --- | --- |
| HTTPS & Redirects | Express sets `app.set('trust proxy', 1)` in `staging`/`production` for TLS proxy handling (`app.js`). | Verify Render API URL and Vercel SPA URL serve valid TLS certs and redirect HTTP -> HTTPS (`301`/`308`). |
| Exact-Origin CORS | `cors()` checks exact membership in `env.ALLOWED_ORIGINS` (`credentials: true`); wildcards rejected in `env.js`. | Confirm browser `Origin` on Vercel staging matches `CLIENT_URL` in Render env (disallowed origins fail CORS). |
| Cookies & CSRF | Refresh cookie uses `HttpOnly`; `requireTrustedOrigin` validates `Origin`/`Referer` on `/auth/refresh` & `/auth/logout`; `noStoreCache` sets `Cache-Control: no-store`. | Confirm Render sets `COOKIE_SECURE=true` + `COOKIE_SAME_SITE=none` when Vercel and Render use separate domains, and confirm cross-origin refresh + CSRF rejection on live host. |
| Security Headers & CSP | Helmet CSP restricts scripts (`checkout.razorpay.com`), frames (`api.razorpay.com`, `checkout.razorpay.com`), images (`res.cloudinary.com`), and connections (`ALLOWED_ORIGINS`, Razorpay); `client/vercel.json` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`. | Inspect live `Response Headers` in browser DevTools on hosted Vercel & Render URLs; confirm zero CSP console violations during Razorpay Test Mode checkout. |
| Health & Readiness | `GET /api/v1/health` and `GET /api/v1/health/ready` tested locally (`200` when healthy, `503 DATABASE_UNAVAILABLE` when disconnected; zero secrets emitted). | Confirm hosted Render `/api/v1/health` reports `appEnv: "staging"`, `razorpayMode: "test"`, and `/api/v1/health/ready` returns `200` against dedicated staging Atlas DB (not dev DB). |

---

## 3. Private S3 / Cloudflare R2 Storage Checklist (Fail-Closed Until Configured)

Code implementation in `server/src/services/storage/s3Private.provider.js` and `storage.service.js` is verified via mocked S3 unit/integration tests (`securityHardening.test.js`): non-predictable `private/disputes/<uuid>.<ext>` and `private/service_orders/<uuid>.<ext>` keys, server-side authorization + college isolation prior to access, path traversal guards, short-lived signed download URLs (`30–300s`, default `120s`), and fail-closed `501` in `APP_ENV=production` without S3.

**Required Staging / Production Provider Environment Variables (Render Secret Manager Only):**
```env
PRIVATE_STORAGE_PROVIDER=s3
PRIVATE_S3_BUCKET=<private-bucket-name>
PRIVATE_S3_REGION=auto                  # or AWS region e.g. ap-south-1
PRIVATE_S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com   # omit for standard AWS S3
PRIVATE_S3_ACCESS_KEY_ID=<bucket-scoped-access-key>
PRIVATE_S3_SECRET_ACCESS_KEY=<bucket-scoped-secret-key>
PRIVATE_S3_FORCE_PATH_STYLE=false       # set true if S3-compatible provider requires path-style URLs
PRIVATE_SIGNED_URL_TTL_SECONDS=120
```

**Manual Live Bucket Verification Steps:**
1. Create bucket with **Block All Public Access** enabled (zero public policy/ACL).
2. Configure CORS on the bucket only if direct browser downloads of presigned URLs are used (`GET` from exact staging Vercel origin).
3. Upload one dispute image and one service deliverable PDF on staging -> confirm object appears under `private/...`, confirm direct unauthenticated bucket URL returns `403`, confirm authorized download URL succeeds and expires after `120s`.

---

## 4. Razorpay TEST MODE & Webhook Verification

- **Code Verification (`PASS`):** `razorpayPayments.test.js` verifies `RAZORPAY_MODE=test`, raw-body HMAC verification, replay/duplicate webhook idempotency (`RazorpayWebhookEvent`), and strict rejection of live mode in staging/testing.
- **Manual Staging Verification Steps:**
  1. Confirm Render env has `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_MODE=test`, `RAZORPAY_KEY_ID=rzp_test_...`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` (never in `client/` `VITE_*`).
  2. Register `https://<render-staging-host>/api/v1/webhooks/razorpay` in Razorpay Dashboard (Test Mode Webhooks) for `payment.captured`, `payment.failed`, `refund.processed`.
  3. Complete 1 end-to-end test booking payment and 1 test service order payment in Razorpay Test Mode -> confirm webhook returns `200`, duplicate delivery is ignored idempotently, and only the target order transitions state.
