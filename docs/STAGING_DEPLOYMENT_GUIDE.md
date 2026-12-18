# CampusX – Staging Deployment Guide (Provider-Agnostic)

**IMPORTANT:** Phase 9 & Phase 10 support **Razorpay TEST MODE ONLY** (`RAZORPAY_MODE=test`) and/or clearly labelled demo simulation (`MOCK`). **Live money processing, payouts, and real escrow are NOT enabled in this release.**

---

## 1. Environment Matrix (`APP_ENV` x `PAYMENT_PROVIDER`)

CampusX separates Node runtime optimization (`NODE_ENV`) from deployment tier (`APP_ENV=development|staging|production`) enforced in `server/src/config/env.js`:

| `APP_ENV` | `NODE_ENV` | `PAYMENT_PROVIDER` | `RAZORPAY_MODE` | Startup Validation Outcome |
| --- | --- | --- | --- | --- |
| `development` | `development` / `test` | `mock` (`MOCK_PAYMENTS_ENABLED=true`) | — | **Allowed** (Local offline demo/testing) |
| `development` | `development` | `razorpay` (`rzp_test_*` + secrets) | `test` | **Allowed** (Local Razorpay Test Mode) |
| `staging` | `production` / `development` | `razorpay` (`rzp_test_*` + secrets) | `test` | **Allowed** (Requires Atlas `MONGODB_URI`, strong `JWT_ACCESS_SECRET` & `OTP_PEPPER`, non-wildcard `CLIENT_URL`, and `COOKIE_SECURE=true` if `NODE_ENV=production`) |
| `staging` | `production` / `development` | `mock` (without `ALLOW_MOCK_PAYMENTS_IN_STAGING=true`) | — | **Rejected** |
| `staging` | `production` / `development` | `mock` (with `ALLOW_MOCK_PAYMENTS_IN_STAGING=true` & `MOCK_PAYMENTS_ENABLED=true`) | — | **Allowed** (Explicitly opted-in simulated fallback) |
| `production` (or `NODE_ENV=production` without `APP_ENV`) | `production` | `mock` / `MOCK_PAYMENTS_ENABLED=true` | — | **Rejected** |
| `production` | `production` | `razorpay` | `test` | **Rejected** (Test mode forbidden in production) |
| Any | Any | `razorpay` | `live` (or `rzp_live_*`) | **Rejected** (Live payments not implemented) |

Additional cross-cutting rules:
- `APP_ENV=development` cannot be combined with `NODE_ENV=production`.
- `COOKIE_SAME_SITE=none` strictly requires `COOKIE_SECURE=true` (required when frontend and backend are hosted on separate domains, e.g. Vercel + Render/Railway).

---

## 2. Recommended Free/College-Demo Staging Architecture

- **Frontend (Static SPA):** Vercel, Netlify, or Cloudflare Pages serving `client/` (`vite build` output `client/dist`). History rewrite is included in `client/vercel.json`.
- **Backend API + Socket.io WebSocket Server:** Render Web Service, Railway, Fly.io, or VPS running `server/` (`npm --prefix server run start` on Node `>= 20`). Avoid serverless-only functions for the backend because **Socket.io requires persistent WebSocket/long-polling connections** and background `node-cron` expiry jobs run in-process (`expireBookings.job.js`, `expireServiceOrders.job.js`).
- **Database:** MongoDB Atlas M0/Shared Replica-Set Cluster (`mongodb+srv://...`) with **Network Access** configured for your backend host's egress IPs (or temporary college demo presentation IP).
- **Public Images (Staging):** Cloudinary (`IMAGE_STORAGE_PROVIDER=cloudinary`) so rental/service thumbnails survive container restarts cleanly.
  - *Storage Caveat:* Private dispute evidence & service-order delivery files (`private_uploads/`) currently persist cleanly to local disk in `development` / `staging` (requiring persistent disk volume on stateless PaaS hosts for multi-day staging) and remain explicitly disabled (`501`) in `APP_ENV=production` until an authenticated remote private object store is wired.

---

## 3. Step-by-Step Staging Deployment Procedure

### Step 1: MongoDB Atlas Setup
1. Open MongoDB Atlas -> **Database Access** -> ensure the application user has `readWrite` permissions strictly on the target database.
2. Open **Network Access** -> add the staging backend egress IPs (for local pre-verification, add your current workstation IP).
3. Initialize indexes safely (non-destructive, never drops collections):
   ```powershell
   npm.cmd --prefix server run db:init-indexes
   ```

### Step 2: Backend Hosting Setup (`server/`)
- **Root Directory:** `server` (or monorepo root with `--prefix server`)
- **Build Command:** `npm install` (or `npm ci`)
- **Start Command:** `npm run start`
- **Health Check Path:** `/api/v1/health/ready`
- **Required Backend Environment Variables for Staging (`APP_ENV=staging`):**
  ```env
  PORT=5000
  NODE_ENV=production
  APP_ENV=staging
  MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/<db>?retryWrites=true&w=majority
  CLIENT_URL=https://your-staging-frontend.vercel.app

  JWT_ACCESS_SECRET=<random-32plus-char-secret>
  JWT_ACCESS_EXPIRES_IN=15m
  REFRESH_TOKEN_TTL_DAYS=7
  OTP_PEPPER=<random-24plus-char-secret>

  # Use 'none' + true when frontend and backend are on different domains
  COOKIE_SECURE=true
  COOKIE_SAME_SITE=none

  # Mail: Resend HTTPS API required in staging & production (console transport forbidden)
  EMAIL_PROVIDER=resend
  EMAIL_FROM=CampusX <no-reply@your-verified-domain.com>
  RESEND_API_KEY=re_<your_resend_api_key>
  EMAIL_REQUEST_TIMEOUT_MS=10000

  # College Allowlist Seed
  DEMO_COLLEGE_NAME=CampusX Demo College
  DEMO_COLLEGE_EMAIL_DOMAINS=demo.ac.in
  ALLOW_MANUAL_COLLEGE_VERIFICATION=true

  # Storage: Cloudinary recommended on hosted staging
  IMAGE_STORAGE_PROVIDER=cloudinary
  CLOUDINARY_CLOUD_NAME=<cloud-name>
  CLOUDINARY_API_KEY=<api-key>
  CLOUDINARY_API_SECRET=<api-secret>

  # Razorpay TEST MODE ONLY
  PAYMENT_PROVIDER=razorpay
  MOCK_PAYMENTS_ENABLED=false
  ALLOW_MOCK_PAYMENTS_IN_STAGING=false
  RAZORPAY_MODE=test
  RAZORPAY_CURRENCY=INR
  RAZORPAY_KEY_ID=rzp_test_<your_test_key_id>
  RAZORPAY_KEY_SECRET=<your_test_key_secret>
  RAZORPAY_WEBHOOK_SECRET=<your_webhook_secret>
  ```
- Note: `server/src/app.js` automatically enables `app.set('trust proxy', 1)` in `staging`/`production` so `express-rate-limit` and TLS cookies work properly behind cloud load balancers.

### Step 3: Frontend Hosting Setup (`client/`)
- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  - `VITE_API_BASE_URL=https://your-staging-backend.example.com/api/v1`
  - Optional: `VITE_SOCKET_URL=https://your-staging-backend.example.com`
- Ensure **zero** backend secrets (`RAZORPAY_KEY_SECRET`, `JWT_ACCESS_SECRET`, `MONGODB_URI`, etc.) are added with `VITE_` prefix.

### Step 4: Razorpay Webhook Endpoint Registration (Test Mode)
1. In Razorpay Dashboard (**Test Mode** -> **Developers -> Webhooks -> + Add New Webhook**):
   - **URL:** `https://your-staging-backend.example.com/api/v1/webhooks/razorpay`
   - **Secret:** Same string configured in `RAZORPAY_WEBHOOK_SECRET`
   - **Events:** `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`

### Step 5: Post-Deploy Verification
1. Render deploys cleanly from root `render.yaml` using Node `22.14.0` (`.nvmrc`: `22`), `npm --prefix server ci --omit=dev` (preserving exact `server/package-lock.json`), and `healthCheckPath: /api/v1/health/ready`. Note: `ALLOWED_ORIGINS` is derived automatically from `CLIENT_URL` in `server/src/config/env.js`.
2. Visit `https://your-staging-backend.example.com/api/v1/health` -> verify `status: "ok"`, `appEnv: "staging"`, `paymentProvider: "razorpay"`, `razorpayMode: "test"`.
3. Visit `https://your-staging-backend.example.com/api/v1/health/ready` -> verify HTTP `200` and `database.isReady: true` against the **dedicated staging Atlas database** (never dev or prod).
4. Run `npm --prefix server run db:migrate -- --dry-run` against the dedicated staging DB, then inspect `SchemaMigration` and Atlas backup retention.
5. Confirm Socket.io live badge/messaging connects over HTTPS WSS without CORS errors.
6. **Transactional Email (Resend HTTPS) Verification:**
   - **Verified Sender Setup:** In the Resend dashboard, add your sending domain, publish the provided **DKIM** and **SPF** DNS records (plus optional DMARC record), and wait until domain status shows **Verified**. Never rely on `console` mail mode or unverified domains on hosted Render services (`EMAIL_PROVIDER=console` and `ALLOW_CONSOLE_EMAIL=true` are blocked at startup when `APP_ENV=staging|production` or `NODE_ENV=production`).
   - **Render Secrets Setup:** In Render Web Service **Environment**:
     - Set `EMAIL_PROVIDER=resend`
     - Set `EMAIL_FROM=CampusX <no-reply@your-verified-domain.com>`
     - Set `RESEND_API_KEY=re_...` as a Render secret environment variable (never commit it and never prefix with `VITE_`).
     - Ensure `CLIENT_URL` is the exact frontend origin URL (used for password reset links and CORS).
   - **Test Registration OTP Delivery:** Submit the registration form on the deployed frontend with an allowed student email, verify the 6-digit OTP arrives in the inbox (valid 5 minutes, single-use), and verify `/verify-email` succeeds and returns no OTP in the API payload.
   - **Test Password Reset Delivery:** Submit `/forgot-password`, confirm the single-use reset link arrives in the inbox with the exact `CLIENT_URL` origin (valid 15 minutes), reset the password, and confirm old refresh sessions are revoked.
   - **Verify Render Logs Contain Zero Secrets/OTPs:** Inspect Render live logs after testing and confirm only structured JSON `email_delivery_sent` / `email_delivery_failed` metadata appears (`provider`, `category`, `requestId`, `status`, `messageId`, `recipientMasked`) — zero `[DEVELOPMENT ONLY - CAMPUSX MAIL]`, zero 6-digit OTPs, zero reset tokens, zero email bodies, zero full recipient emails, and zero `RESEND_API_KEY` values.
7. Execute the full 13-step live staging regression in `docs/PRODUCTION_RELEASE_GATE.md` before any faculty demonstration.
