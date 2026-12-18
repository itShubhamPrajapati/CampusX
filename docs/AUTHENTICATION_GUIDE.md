# CampusX – Authentication & Verification Guide

This guide documents the CampusX dual authentication architecture:
- **Student accounts (`STUDENT`):** Firebase Authentication (Email/Password + email verification links + Firebase password-reset links), backed by MongoDB Atlas as the sole authority for `collegeId`, `role`, `verificationStatus`, `accountStatus`, and DPDP consent state.
- **Administrator accounts (`ADMIN` / `SUPER_ADMIN`):** CampusX JWT + HttpOnly rotating `RefreshSession` + AES-256-GCM TOTP MFA + Resend transactional email (`PasswordResetToken`).

---

## 1. Student Registration & Verification Link Flow (`STUDENT`)

1. Student visits `/register` and submits `fullName`, `email`, `password`, `confirmPassword`, `termsAccepted`, `coreNoticeAccepted`, and `declaredAdult` (`DPDP_ALLOW_UNDER_18_REGISTRATION=false` blocks under-18 registration).
2. Client creates the Firebase Email/Password account (`createUserWithEmailAndPassword`), sends a Firebase verification link (`sendEmailVerification`), and calls `POST /api/v1/auth/firebase/register` with the verified Firebase ID token.
3. Server middleware (`authenticateFirebaseIdentity`) verifies the Firebase RS256 ID token via Firebase Admin SDK (`firebaseAdmin.js`) and ignores/rejects any client-supplied `role`, `collegeId`, `emailVerified`, or `firebaseUid`.
4. Backend matches the normalized email domain against active `College` records (or sets `collegeId: null` when `ALLOW_MANUAL_COLLEGE_VERIFICATION=true`).
5. **Existing Legacy Student Linking:** If an eligible existing `STUDENT` profile matches the normalized email without a `firebaseUid`, linking happens **only** once Firebase confirms `email_verified === true`, preserving `_id`, `collegeId`, listings, bookings, verification history, and DPDP consents. Suspended, anonymized, or `ADMIN`/`SUPER_ADMIN` accounts cannot be linked via public signup.
6. On `/verify-email`, the student checks their inbox, opens the verification link, and clicks **Refresh Verification Status** (`reload()` + `getIdToken(true)` + `GET /api/v1/auth/me` or `/auth/firebase/register`), which syncs `emailVerifiedAt` strictly from Firebase Admin's verified token claim before routing to `/verification-pending`.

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

- **Students (`STUDENT`):** `ForgotPassword.jsx` calls Firebase `sendPasswordResetEmail` (with Email Enumeration Protection enabled) and `POST /api/v1/auth/forgot-password` skips token generation for students so `PasswordResetToken` and `passwordHash` are never created or altered. Reset links route through Firebase's hosted secure reset handler and invalidate old Firebase sessions.
- **Administrators (`ADMIN` / `SUPER_ADMIN`):** Continue using CampusX's `PasswordResetToken` (15-minute expiry) and `/reset-password?token=...`, which revokes all active `RefreshSession` records on completion. Note: Admin forgot-password email delivery (and Admin student-verification decision notification emails) require configuring an optional transactional email provider such as `EMAIL_PROVIDER=resend` (`RESEND_API_KEY` + verified `EMAIL_FROM`); when `EMAIL_PROVIDER=disabled`, those outbound admin emails are unavailable while Admin password login, TOTP MFA, and approval actions remain fully functional.

---

## 8. Environment Variables

See [server/.env.example](../server/.env.example) and [client/.env.example](../client/.env.example). Hosted `staging` and `production` environments require `STUDENT_AUTH_PROVIDER=firebase`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_CHECK_REVOKED=true`, `JWT_ACCESS_SECRET`, `OTP_PEPPER`, and `COOKIE_SECURE=true`, and forbid `FIREBASE_AUTH_EMULATOR_HOST` and console email delivery (`EMAIL_PROVIDER=console` / `ALLOW_CONSOLE_EMAIL=true`). With `STUDENT_AUTH_PROVIDER=firebase`, hosted environments allow `EMAIL_PROVIDER=disabled` without Resend credentials (optional `EMAIL_PROVIDER=resend` with `RESEND_API_KEY` + `EMAIL_FROM` is only required if Admin password-reset or Admin notification emails are enabled).

---

## 9. Starting & Testing Authentication

- Start app: `npm run dev` (or `npm.cmd run dev` on restricted Windows PowerShell)
- Run backend auth + health tests (uses `mongodb-memory-server` & mocked mail): `npm run test:server`
- Run frontend routing + auth guard tests: `npm run test:client`
