# CampusX – Authentication & Verification Guide

This guide documents the Phase 2 authentication, college domain validation, email OTP verification, student ID approval, and session management system.

---

## 1. Registration Flow

1. Student visits `/register` and submits `fullName`, `email`, `password`, `confirmPassword`, and `termsAccepted`.
2. Backend (`POST /api/v1/auth/register`) normalizes the email (`trim().toLowerCase()`), validates password strength (10–128 chars, letter + number), and checks the email domain against `College` records with `status: 'ACTIVE'`.
3. If no active college matches:
   - When `ALLOW_MANUAL_COLLEGE_VERIFICATION=true`, registration succeeds with `collegeId: null` and `manualCollegeVerification: true` (still requires admin approval).
   - When `ALLOW_MANUAL_COLLEGE_VERIFICATION=false`, registration is rejected with `400 UNAPPROVED_COLLEGE_DOMAIN`.
4. New accounts always receive `role: 'STUDENT'`, `emailVerifiedAt: null`, `verificationStatus: 'NOT_SUBMITTED'`, and `accountStatus: 'ACTIVE'`. Public `ADMIN` / `SUPER_ADMIN` registration is never permitted.

---

## 2. Email OTP Verification Flow

1. Upon registration, the server generates a cryptographically random 6-digit numeric OTP, hashes it with HMAC-SHA256 (`OTP_PEPPER`), and stores it in `EmailOTP` with a 5-minute expiry (`OTP_TTL_MINUTES`).
2. Delivery runs via `server/src/services/mail/mail.service.js`:
   - `MAIL_MODE=console` (allowed **only** in `development` / `test`): prints the `[DEVELOPMENT ONLY]` verification code to the backend terminal. Never exposed in API JSON responses.
   - `MAIL_MODE=smtp` (required in `production`): sends email through Nodemailer using configured SMTP credentials.
3. Student submits the OTP to `POST /api/v1/auth/verify-email`:
   - Enforces expiry (5 min), maximum attempts (`OTP_MAX_ATTEMPTS=5`), and atomic consumption (`consumedAt`) to block concurrent replay.
   - Sets `user.emailVerifiedAt` on success.
4. `POST /api/v1/auth/resend-verification` enforces a 60-second cooldown (`OTP_RESEND_COOLDOWN_SECONDS`), invalidates older unconsumed codes, and returns a generic response to avoid account enumeration.

---

## 3. College Domain Configuration

Configure your institution's domain in `server/.env`:

```env
DEMO_COLLEGE_NAME=Your Institute Name
DEMO_COLLEGE_EMAIL_DOMAINS=yourcollege.ac.in,students.yourcollege.edu.in
ALLOW_MANUAL_COLLEGE_VERIFICATION=true
```

- Do not assume `.edu` only—Indian institutional domains such as `.ac.in`, `.edu.in`, or custom college domains are supported.
- When the server boots with a valid `MONGODB_URI` (or when `npm run seed:demo` runs), `seedConfiguredCollege()` idempotently upserts the configured `College` record and adds its `emailDomains`.

---

## 4. Manual Student Verification & Admin Approval

1. After verifying their email, the student signs in and visits `/verification-pending`.
2. Student submits `studentId`, `department`, and `academicYear` via `POST /api/v1/users/verification`.
   - Backend checks `emailVerifiedAt !== null`, `role === 'STUDENT'`, and college-level `studentId` uniqueness.
   - Sets `verificationStatus: 'PENDING_VERIFICATION'` and `verificationSubmittedAt`.
3. Student cannot self-approve (`PATCH /api/v1/users/profile` cannot modify `role` or `verificationStatus`).
4. An `ADMIN` or `SUPER_ADMIN` signs in at `/login` and opens `/admin`:
   - Views queue (`GET /api/v1/admin/verifications`), inspects details (`GET /api/v1/admin/verifications/:userId`).
   - Approves (`PATCH /api/v1/admin/verifications/:userId/approve`) → sets `VERIFIED`, `verificationReviewedAt`, `verificationReviewedBy`.
   - Or rejects (`PATCH /api/v1/admin/verifications/:userId/reject`) with a `reason` → sets `REJECTED`. Rejected students see the reason on `/verification-pending` and can resubmit.

---

## 5. Admin Seeding (`npm run seed:demo`)

Add the initial admin credentials in `server/.env` (never hardcode or commit `.env`):

```env
SEED_ADMIN_NAME=Campus Administrator
SEED_ADMIN_EMAIL=admin@yourcollege.ac.in
SEED_ADMIN_PASSWORD=ChooseAStrongPassword123
```

Run from root or `server/`:

```bash
npm run seed:demo
```

- Idempotent: if the admin email already exists, its existing password is preserved.
- Skips admin creation if any `SEED_ADMIN_*` variable is missing.

---

## 6. Login, Refresh-Token Rotation & Logout

1. `POST /api/v1/auth/login` verifies the bcrypt password hash, blocks `SUSPENDED` accounts (`403`), issues a 15-minute JWT access token in the JSON response, and sets a 7-day cryptographically random opaque refresh token inside an HTTP-only cookie (`campusx_refresh_token`).
2. Only the SHA-256 hash of the refresh token is persisted in MongoDB (`RefreshSession`).
3. On page reload, `AuthContext` calls `POST /api/v1/auth/refresh` using `withCredentials: true` to obtain a fresh in-memory access token—no tokens are stored in `localStorage`.
4. **Refresh-Token Rotation:** Every `POST /api/v1/auth/refresh` atomically revokes the used `RefreshSession` and issues a new cookie + session. If a revoked refresh token is replayed, all active sessions for that user are immediately revoked (`401 REFRESH_TOKEN_REUSED`).
5. `POST /api/v1/auth/logout` revokes the current `RefreshSession` and clears the cookie.

---

## 7. Forgot & Reset Password

1. `POST /api/v1/auth/forgot-password` generates a single-use opaque token (15-minute expiry), stores only its SHA-256 hash in `PasswordResetToken`, emails a link to `/reset-password?token=...`, and always returns a generic `200` message.
2. `POST /api/v1/auth/reset-password` atomically consumes the token, hashes the new password, and revokes **all** active `RefreshSession` records for that user.

---

## 8. Environment Variables (`server/.env`)

See [server/.env.example](../server/.env.example) for the complete template. In `NODE_ENV=production`, startup validation rejects weak/missing `JWT_ACCESS_SECRET` or `OTP_PEPPER`, rejects `MAIL_MODE=console`, requires `COOKIE_SECURE=true`, and requires full SMTP credentials.

---

## 9. Starting & Testing Authentication

- Start app: `npm run dev` (or `npm.cmd run dev` on restricted Windows PowerShell)
- Run backend auth + health tests (uses `mongodb-memory-server` & mocked mail): `npm run test:server`
- Run frontend routing + auth guard tests: `npm run test:client`
