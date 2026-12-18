# CampusX DPDP Staging Release Package

**Branch:** `feature/campusx-dpdp-compliance`  
**Base Branch:** `main` (unmodified; zero commits ahead, working tree held uncommitted pending explicit operator approval)  
**Dedicated Staging Render Blueprint (`render.yaml`):**
- **Staging Backend Web Service (`campusx-staging-api`):** `https://<campusx-staging-api-url>.onrender.com`
- **Staging Frontend Static Site (`campusx-staging-frontend`):** `https://<campusx-staging-frontend-url>.onrender.com`

> **Strict Separation Rule:** Do NOT reference, target, or deploy onto existing live academic demo services or existing dev/live databases. Keep `RAZORPAY_MODE=test`, `DPDP_ALLOW_UNDER_18_REGISTRATION=false`, `DPDP_CHILDREN_MODE_ENABLED=false`, and `DPDP_AUTO_RETENTION_JOB_ENABLED=false`. Do NOT commit, push, merge, or deploy without explicit approval.

---

## 1. Git Diff Summary Against `main`

- **Branch Commits Ahead of `main`:** `0` (`git log --oneline main..HEAD` empty; all work isolated on `feature/campusx-dpdp-compliance`)
- **Tracked Modified Files:** `33` files (`render.yaml`, `docs/FINAL_STAGING_VERIFICATION.md`, `server/src/scripts/initIndexes.js`, `7` client files, `23` server code/env files)
- **Untracked New Files:** `39` files (`6` client, `24` server, `9` under `docs/privacy/`)
- **Dependency / Lockfile Changes:** **None** (`package.json`, `client/package.json`, `server/package.json`, and lockfiles remain identical to `main`).
- **Scope Verification:** Zero unrelated refactoring, zero `main` changes, and zero unauthorized changes to production or live demo configs.

---

## 2. Modified Files, New Files, Migrations, Index Audit & Env Vars

### 2.1 Tracked Modified Files (`33`)
- **Root / Infra (`1`):** `render.yaml` (adds `campusx-staging-frontend` Static Site + explicit `DPDP_*` vars on `campusx-staging-api`)
- **Docs (`1`):** `docs/FINAL_STAGING_VERIFICATION.md` (reflects DPDP branch baseline, 34-model index audit, and unverified external prerequisites)
- **Client (`7`):** `client/src/app/router.jsx`, `client/src/components/layout/Footer.jsx`, `client/src/features/auth/authSchemas.js`, `client/src/layouts/AdminLayout.jsx`, `client/src/layouts/DashboardLayout.jsx`, `client/src/pages/Register.jsx`, `client/vite.config.js`
- **Server (`24`):** `server/.env.example`, `server/src/app.js`, `server/src/config/env.js`, `server/src/middleware/authenticate.js`, `server/src/middleware/errorHandler.js`, `server/src/middleware/requireVerifiedStudent.js`, `server/src/models/AuditLog.js`, `server/src/models/User.js`, `server/src/modules/admin/adminScope.js`, `server/src/modules/auth/auth.service.js`, `server/src/modules/auth/auth.validation.js`, `server/src/modules/bookings/booking.service.js`, `server/src/modules/chat/chat.service.js`, `server/src/modules/deposits/deposit.service.js`, `server/src/modules/disputes/dispute.service.js`, `server/src/modules/payments/payment.service.js`, `server/src/modules/payments/razorpay.service.js`, `server/src/modules/rentals/rental.service.js`, `server/src/modules/serviceOrders/serviceOrder.service.js`, `server/src/modules/serviceProfiles/serviceProfile.service.js`, `server/src/modules/services/service.service.js`, `server/src/scripts/initIndexes.js` (extends explicit index audit to all 11 DPDP models), `server/src/server.js`, `server/src/utils/logger.js`

### 2.2 New Files (`39`)
- **Client (`6`):** `client/src/features/privacy/privacyApi.js`, `client/src/features/privacy/privacyHooks.js`, `client/src/pages/PrivacyPolicy.jsx`, `client/src/pages/PrivacyCenter.jsx`, `client/src/pages/AdminPrivacy.jsx`, `client/src/__tests__/PrivacyDPDP.test.jsx`
- **Server (`24`):** `server/src/jobs/retentionCleanup.job.js`, `11` DPDP Mongoose models (`BreachIncident.js`, `ConsentRecord.js`, `DataNomination.js`, `DataPrincipalRequest.js`, `ParentalConsentRecord.js`, `PrivacyGrievance.js`, `PrivacyNotice.js`, `RetentionJobRun.js`, `RetentionPolicyRule.js`, `VendorDeletionTask.js`, `VendorProcessor.js`), `11` modules under `server/src/modules/privacy/`, and `server/tests/dpdpPrivacy.test.js`
- **Docs (`9`):** `CONSENT_DESIGN.md`, `DATA_FLOW.md`, `DATA_INVENTORY.md`, `DPDP_GAP_ASSESSMENT.md`, `INCIDENT_RESPONSE.md`, `LEGAL_REVIEW_CHECKLIST.md`, `PROCESSOR_REGISTER.md`, `RETENTION_POLICY.md`, `STAGING_RELEASE_PACKAGE.md` under `docs/privacy/`

### 2.3 Migrations & Non-Destructive DPDP Index Audit
- **Schema Migrations:** No destructive migration scripts added (`server/src/migrations/0001_verify_core_indexes_and_defaults.js` remains untouched). New fields on `User` (`privacyPermissions`, `ageDeclaration`, `privacyPreferences`) carry safe schema defaults.
- **Explicit Index Audit (`server/src/scripts/initIndexes.js`):** Extended from 23 core models to audit **all 34 registered models** (all 23 pre-DPDP models + all 11 new DPDP collections) without `syncIndexes()` or dropping existing indexes/data.
- **Idempotent Lazy Privacy Seed:** `ensureDefaultPrivacySeed()` initializes `PrivacyNotice` (`1.0.0`), `RetentionPolicyRule` (`14` categories), and `VendorProcessor` (`6` processors) using `$setOnInsert` / non-destructive checks.

---

## 3. Required Staging Environment Configuration (Placeholders Only for Secrets)

### 3.1 Render Backend (`campusx-staging-api` — `server/`)
| Key | Required Staging Value / Format | Secret? | Notes |
|---|---|---|---|
| `NODE_ENV` | `production` | No | Node optimization flag |
| `APP_ENV` | `staging` | No | Enforces staging guards in `env.js` |
| `PORT` | `5000` | No | Express HTTP port |
| `MONGODB_URI` | `mongodb+srv://<staging_user>:<staging_pass>@<staging_cluster>.mongodb.net/<staging_db>?retryWrites=true&w=majority` | Yes | Dedicated staging DB only |
| `CLIENT_URL` | `https://<campusx-staging-frontend-url>.onrender.com` | No | Dedicated staging SPA origin |
| `COOKIE_SECURE` | `true` | No | Required for cross-origin cookies |
| `COOKIE_SAME_SITE` | `none` | No | Required across separate Render subdomains |
| `JWT_ACCESS_SECRET` | `<fresh-random-64-hex-chars>` | Yes | Freshly rotated for staging |
| `STUDENT_AUTH_PROVIDER` | `firebase` | No | Routes students to Firebase Auth; Admins remain on CampusX JWT |
| `FIREBASE_PROJECT_ID` | `<staging-firebase-project-id>` | No | Dedicated staging Firebase project only |
| `FIREBASE_CLIENT_EMAIL` | `<firebase-adminsdk-svc@project.iam.gserviceaccount.com>` | Yes | Service account email |
| `FIREBASE_PRIVATE_KEY` | `<-----BEGIN PRIVATE KEY-----...>` | Yes | Escaped newlines (`\n`) supported |
| `FIREBASE_CHECK_REVOKED` | `true` | No | Rejects revoked student Firebase tokens |
| `OTP_PEPPER` | `<fresh-random-64-hex-chars>` | Yes | Freshly rotated for staging |
| `MFA_ENCRYPTION_KEY` | `<fresh-random-64-hex-chars>` | Yes | Dedicated TOTP secret key |
| `PAYMENT_PROVIDER` | `razorpay` | No | Test Mode checkout |
| `MOCK_PAYMENTS_ENABLED` | `false` | No | Disabled in staging |
| `ALLOW_MOCK_PAYMENTS_IN_STAGING` | `false` | No | Disabled in staging |
| `RAZORPAY_MODE` | `test` | No | Strictly Test Mode |
| `RAZORPAY_CURRENCY` | `INR` | No | Indian Rupees |
| `RAZORPAY_KEY_ID` | `rzp_test_<staging_test_key_id>` | Yes | Test Mode key only |
| `RAZORPAY_KEY_SECRET` | `<staging_razorpay_test_secret>` | Yes | Test Mode secret |
| `RAZORPAY_WEBHOOK_SECRET` | `<staging_razorpay_webhook_secret>` | Yes | Bound to staging webhook endpoint |
| `IMAGE_STORAGE_PROVIDER` | `cloudinary` | No | Public listing/portfolio images only |
| `CLOUDINARY_CLOUD_NAME` / `API_KEY` / `API_SECRET` | `<staging_cloudinary_values>` | Yes | Dedicated folder / deletion perms |
| `PRIVATE_STORAGE_PROVIDER` | `s3` | No | Private evidence & order files |
| `PRIVATE_S3_BUCKET` / `REGION` / `ENDPOINT` | `<staging_private_bucket_config>` | Mixed | Block Public Access = ON |
| `PRIVATE_S3_ACCESS_KEY_ID` / `SECRET_ACCESS_KEY` | `<staging_iam_scoped_keys>` | Yes | Scoped to `private/*` only |
| `PRIVATE_S3_FORCE_PATH_STYLE` | `false` (or `true` for path-style R2/MinIO) | No | Matches provider endpoint |
| `PRIVATE_SIGNED_URL_TTL_SECONDS` | `120` | No | Bounded `30..300s` signed download URL |
| `MAIL_MODE` | `smtp` | No | Verified SMTP relay |
| `MAIL_FROM` / `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | `<staging_smtp_values>` | Yes | Staging SMTP relay credentials |
| `DPDP_DPO_NAME` | `<Monitored Staging Grievance Officer Name>` | No | Non-placeholder contact |
| `DPDP_DPO_EMAIL` | `<monitored-staging-dpo@domain.example>` | No | Monitored inbox |
| `DPDP_REQUIRE_SIGNUP_PRIVACY` | `true` | No | Requires notice + adult declaration on API signup |
| `DPDP_ALLOW_UNDER_18_REGISTRATION` | `false` | No | Rejects under-18 signup (`403`) |
| `DPDP_CHILDREN_MODE_ENABLED` | `false` | No | Keeps child/parental consent workflow gated off |
| `DPDP_AUTO_RETENTION_JOB_ENABLED` | `false` | No | Disables scheduled daily `node-cron` purge |
| `DPDP_CONSENT_MANAGER_INTEGRATION_ENABLED` | `false` | No | Rule 4 gate (13 Nov 2026) |
| `DPDP_REGIONAL_LANGUAGE_UI_ENABLED` | `false` | No | Eighth Schedule localization gate |

### 3.2 Render Frontend (`campusx-staging-frontend` — `client/`)
| Key | Required Staging Value / Format | Notes |
|---|---|---|
| `NODE_VERSION` | `22.24.0` | Matches backend runtime |
| `VITE_API_BASE_URL` | `https://<campusx-staging-api-url>.onrender.com/api/v1` | Dedicated staging backend API URL |
| `VITE_SOCKET_URL` | `https://<campusx-staging-api-url>.onrender.com` | Dedicated staging WebSocket host |
| `VITE_FIREBASE_API_KEY` | `<staging-firebase-web-api-key>` | Public Firebase Web App config |
| `VITE_FIREBASE_AUTH_DOMAIN` | `<staging-firebase-project>.firebaseapp.com` | Must list staging Render origin in Authorized Domains |
| `VITE_FIREBASE_PROJECT_ID` | `<staging-firebase-project-id>` | Matches backend `FIREBASE_PROJECT_ID` |
| `VITE_FIREBASE_APP_ID` | `<staging-firebase-app-id>` | Public Firebase Web App ID |

*(Never expose backend secrets or Razorpay secrets in any `VITE_*` variable.)*

---

## 4. Operator Prerequisites Setup & Verification Runbook

### 4.1 Dedicated Staging MongoDB Atlas Database & Snapshot / Restore Drill
1. Create or confirm an isolated **staging database/cluster** in MongoDB Atlas (completely separate from `campusx-dev` and any live academic demo database).
2. Create a least-privilege Atlas database user (`readWrite` scoped exclusively to the staging database) and allowlist Render staging outbound IPs under **Network Access**.
3. Verify backup capability (Atlas Cloud Backup schedule or scheduled `mongodump --archive=... --gzip --oplog`) and execute one isolated restore verification against a **temporary staging database** (never overwrite an active DB).
4. Once `MONGODB_URI` is pointed at the staging DB, run read-only dry-run and non-destructive index initialization:
   ```powershell
   npm --prefix server run db:migrate -- --dry-run
   npm --prefix server run db:init-indexes
   ```
   Confirm `0` index conflicts across all 34 models (23 core + 11 DPDP).

### 4.2 Fresh Staging-Only Secrets
Generate fresh secrets locally without echoing them into shared logs or Git:
```powershell
node -e "const c=require('node:crypto'); console.log('JWT_KEY_LEN_HEX:', c.randomBytes(32).toString('hex').length);"
# Generate separate random 64-hex values in a secure password manager / Render secret input directly for:
# JWT_ACCESS_SECRET, OTP_PEPPER, MFA_ENCRYPTION_KEY, RAZORPAY_WEBHOOK_SECRET
```
Confirm zero secret reuse from local dev or live academic demo services.

### 4.3 Private S3 / Cloudflare R2 Bucket & Least-Privilege IAM Configuration
1. Create a **dedicated private staging bucket** (`Block all public access = ON`, server-side encryption enabled, versioning optional/bucket lifecycle reviewed).
2. Attach an IAM user/token policy restricted strictly to object operations under the `private/` prefix in the staging bucket:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
         "Resource": "arn:aws:s3:::<staging-private-bucket>/private/*"
       }
     ]
   }
   ```
   *(Never grant `s3:*`, public ACL grants, or cross-bucket permissions.)*
3. Configure bucket CORS only if direct presigned `GET` downloads require browser headers from `https://<campusx-staging-frontend-url>.onrender.com`.
4. Post-deploy verification on staging:
   - Upload a private dispute/order file -> confirm returned key begins with `private/` (`storageProvider: 's3'`).
   - Confirm direct unauthenticated `https://<bucket-url>/private/...` returns `403`.
   - Confirm authenticated download endpoint generates a working presigned URL (`120s` TTL, `private, no-store`) and stops working after expiry.
   - Verify deletion triggers `DeleteObjectCommand` cleanly during test erasure (`VendorDeletionTask.status === 'COMPLETED'`).

### 4.4 Cloudinary Deletion Credentials
1. Use a dedicated Cloudinary staging environment or restricted API key/folder (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`).
2. Confirm `uploader.destroy(...)` succeeds during a staging rental/service image delete and test erasure cleanup (`VendorDeletionTask` for `vendorKey: 'cloudinary'` transitions to `COMPLETED`).

### 4.5 Email Mode (`disabled` vs Optional `resend`) & Monitored DPO Mailbox
1. For Firebase-only student authentication without purchasing a Resend domain, set `STUDENT_AUTH_PROVIDER=firebase` and `EMAIL_PROVIDER=disabled` (all student verification links & password resets are delivered directly by Firebase Authentication; Admin password-reset emails & approval notification emails remain disabled without console fallback). Optionally configure `EMAIL_PROVIDER=resend`, verified `EMAIL_FROM` domain (SPF/DKIM/DMARC), and `RESEND_API_KEY` if Admin email resets/notifications are needed.
2. Configure `DPDP_DPO_EMAIL` to a **monitored staging/governance email inbox** (not `privacy@campusx.local`) and `DPDP_DPO_NAME`.

### 4.7 Firebase Staging Smoke Test Runbook (Manual Verification Required)
1. Provision a **separate staging Firebase project** with Email/Password enabled, passwordless Email Link Sign-In disabled, and **Email Enumeration Protection enabled**.
2. Add the staging Render frontend domain to Firebase **Authorized Domains**.
3. Register a genuinely new test student on `/register` with mandatory DPDP consent + 18+ confirmation.
4. Confirm Firebase sends the verification link to the student's inbox, open the link, and click **Refresh Verification Status** on `/verify-email` to confirm MongoDB `emailVerifiedAt` updates.
5. Complete Student ID submission on `/verification-pending` and approve as Admin (signing in via CampusX Admin JWT + TOTP MFA).
6. Sign out and sign back in as the verified Student; confirm Socket.IO connects cleanly and `/admin` routes remain blocked (`403`).
7. Request Forgot Password on `/forgot-password`, open Firebase's reset link, change the password, and sign in with the new password.
8. Inspect Render backend logs and confirm zero Firebase private keys, raw ID tokens, reset OOB codes, or full student emails appear.

### 4.6 Razorpay TEST MODE Webhook Registration
1. Open **Razorpay Dashboard -> Switch to TEST MODE -> Developers -> Webhooks -> + Add New Webhook**.
2. Set Webhook URL to `https://<campusx-staging-api-url>.onrender.com/api/v1/webhooks/razorpay`.
3. Set Secret to the exact staging-only `RAZORPAY_WEBHOOK_SECRET` configured in `campusx-staging-api`.
4. Subscribe strictly to: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`.
5. Run one Test Mode booking checkout and confirm signature validation + webhook reconciliation (`200`).

---

## 5. Rollback & Database Recovery Steps

1. **Instant App Rollback:** Use Render Dashboard -> **Rollback to previous deploy** on `campusx-staging-api` / `campusx-staging-frontend` (pre-DPDP code remains compatible with existing collections).
2. **Env Kill-Switches (Zero Redeploy):** Keep `DPDP_AUTO_RETENTION_JOB_ENABLED=false`, `DPDP_ALLOW_UNDER_18_REGISTRATION=false`, `DPDP_CHILDREN_MODE_ENABLED=false`, and toggle `DPDP_REQUIRE_SIGNUP_PRIVACY=false` only for emergency staging triage.
3. **Database Recovery:** Restore from the pre-deploy staging Atlas Snapshot / `mongodump` into an isolated staging DB (never live/production), run `npm --prefix server run db:init-indexes`, and verify `GET /api/v1/health/ready`. Do not delete `AuditLog`, `DepositLedgerEntry`, or `Payment` rows.
