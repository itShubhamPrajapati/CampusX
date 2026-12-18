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

  # Student auth via Firebase Authentication (no Resend domain required when EMAIL_PROVIDER=disabled)
  STUDENT_AUTH_PROVIDER=firebase
  FIREBASE_PROJECT_ID=<staging-project-id>
  FIREBASE_CLIENT_EMAIL=<service-account-email>
  FIREBASE_PRIVATE_KEY="<private-key-with-escaped-newlines>"
  FIREBASE_CHECK_REVOKED=true

  # Mail: Firebase sends all student verification & password-reset emails.
  # Set EMAIL_PROVIDER=disabled in staging/prod when Resend is not configured (console transport forbidden).
  EMAIL_PROVIDER=disabled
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
6. **Firebase Student Auth & Disabled Backend Mail Verification:**
   - **Firebase-Only Student Email Flows:** With `STUDENT_AUTH_PROVIDER=firebase` and `EMAIL_PROVIDER=disabled`, Firebase Authentication handles student registration, verification links, login, and password-reset links directly without Resend credentials or a custom sending domain (`EMAIL_PROVIDER=console` and `ALLOW_CONSOLE_EMAIL=true` remain blocked at startup in `staging` and `production`).
   - **Email-Dependent Admin Functionality Unavailable Without Resend:** When `EMAIL_PROVIDER=disabled`, Admin/Super Admin password-reset emails (`POST /api/v1/auth/forgot-password` for admin accounts) and outbound email notifications on Student ID approval/rejection are unavailable (`mailService` fails closed without console fallback; Admin password login, TOTP MFA, and in-app verification approvals continue working normally). Configure `EMAIL_PROVIDER=resend` + `RESEND_API_KEY` + verified `EMAIL_FROM` only if you want those Admin emails delivered.
   - **Test Firebase Registration & Verification:** Submit `/register` with an allowed student email, verify Firebase delivers the verification link, open the link, and confirm `/verify-email` completes verification without touching backend mail.
   - **Test Student Password Reset:** Submit `/forgot-password`, confirm Firebase delivers the reset link, update the password via Firebase's handler, and confirm login succeeds with the new password.
   - **Verify Render Logs Contain Zero Secrets/PII:** Inspect Render live logs after testing and confirm zero `[LOCAL DEV ONLY - CAMPUSX MAIL]`, zero OTPs, zero reset tokens, zero email bodies, zero full recipient emails, and zero `FIREBASE_PRIVATE_KEY` / `RESEND_API_KEY` values appear.
7. Execute the full 13-step live staging regression in `docs/PRODUCTION_RELEASE_GATE.md` before any faculty demonstration.
