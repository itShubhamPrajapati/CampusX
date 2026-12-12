# CampusX Secret Rotation Runbook

**Policy:** Never commit `.env` files, print secrets in logs, or rotate secrets casually right before a live demonstration without verifying downstream services. Keep Razorpay strictly in **TEST MODE** (`rzp_test_*`).

---

## 1. Secret Inventory (`server/src/config/env.js`)

| Variable | Purpose | Impact of Rotation |
| --- | --- | --- |
| `JWT_ACCESS_SECRET` | Signs 15-minute JWT access tokens & MFA challenge tokens (`>= 32` chars, non-weak) | Immediately invalidates all active access tokens and pending 5-minute MFA challenges; users re-authenticate or rotate via valid refresh cookies. |
| `MFA_ENCRYPTION_KEY` | AES-256-GCM key encrypting Admin TOTP MFA secrets (`>= 32` chars recommended; falls back to derived `JWT_ACCESS_SECRET`) | If rotated without decrypting/re-encrypting `User.mfa.secretEncrypted`, enrolled admins must re-enroll using a single-use recovery code or pre-rotation disable. |
| `OTP_PEPPER` | Server-side pepper for hashed email OTPs & MFA recovery code HMAC (`>= 16` chars) | Unverified pending 5-minute email OTPs fail validation; affected students click "Resend OTP". Enrolled admins should regenerate MFA recovery codes post-rotation. |
| `MONGODB_URI` | MongoDB / Atlas connection string (`mongodb+srv://...`, includes DB user password) | Requires rolling restart after updating connection string; old DB user password/account can then be disabled. |
| **Admin Password** (`ADMIN` / `SUPER_ADMIN`) | Privileged console credential (`SEED_ADMIN_PASSWORD` / per-admin account password) | Revokes all active `RefreshSession` records for that admin account (`resetPassword` / manual rotation) and requires TOTP MFA if enabled. |
| `SMTP_PASS` / `SMTP_USER` | Transactional email transport (`MAIL_MODE=smtp`) | Requires matching provider credential update before revoking old app password. |
| `CLOUDINARY_API_SECRET` / `CLOUDINARY_API_KEY` | Image upload provider (`IMAGE_STORAGE_PROVIDER=cloudinary`) | Existing stored image URLs continue loading; new uploads require updated secret. |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay **TEST MODE** Checkout (`rzp_test_*`) | Must stay `rzp_test_*`; update client/server order creation credentials together. |
| `RAZORPAY_WEBHOOK_SECRET` | Verifies HMAC-SHA256 on `/api/v1/webhooks/razorpay` | Update in Razorpay Dashboard (Test Mode Webhooks) and Render env simultaneously to prevent webhook `401` rejections. |
| Platform / CI Secrets | Vercel, Render, GitHub Actions tokens | Rotate in respective provider security settings if contributor access changes or leak is suspected. |

---

## 2. Standard Zero/Low-Downtime Rotation Steps

1. **Generate strong random entropy** (example using Node.js locally; never log the output to shared chat or CI logs):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
2. **Database Credential Rotation (`MONGODB_URI`):**
   - Create a **new** least-privilege database user in MongoDB Atlas (`readWrite` on CampusX DB only).
   - Update `MONGODB_URI` in the hosting environment (`Render` / local `.env`) and restart/redeploy the server.
   - Verify `/api/v1/health/ready` returns `200` (`connected: true`).
   - Delete or disable the old MongoDB Atlas user only after confirming zero active errors.
3. **JWT Signing Secret Rotation (`JWT_ACCESS_SECRET`):**
   - Update `JWT_ACCESS_SECRET` (`>= 32` chars, high entropy) in host secrets.
   - Restart the backend service.
   - If rotating due to **suspected compromise**, also revoke active sessions in MongoDB:
     - Set `revokedAt = new Date()` on open `RefreshSession` records.
     - Invalidate unused `PasswordResetToken` records (`usedAt = new Date()`).
4. **OTP Pepper Rotation (`OTP_PEPPER`):**
   - Update `OTP_PEPPER` (`>= 16` chars) and restart the backend; active 5-minute OTPs expire naturally or can be re-issued via `/api/v1/auth/resend-verification`.
5. **Razorpay Test Mode Keys & Webhook Secret (`RAZORPAY_*`):**
   - Regenerate Test Mode keys or webhook secret in Razorpay Dashboard (ensure Test Mode toggle is active).
   - Update `RAZORPAY_KEY_ID` (must remain `rzp_test_*`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in backend env.
   - Verify no `RAZORPAY_KEY_SECRET` appears in `client/` env vars or Vite build artifacts.
6. **Cloudinary, Private S3/R2 & SMTP Credentials:**
   - Generate new API key/secret, S3/R2 access keys (`PRIVATE_S3_ACCESS_KEY_ID` / `PRIVATE_S3_SECRET_ACCESS_KEY`), or SMTP app password in provider dashboard, update backend env, redeploy, verify one upload / signed download / test email, then revoke the old credential.
7. **Administrator Password Rotation (`ADMIN` / `SUPER_ADMIN`):**
   - Trigger password reset or update the admin password from an authenticated session / isolated recovery procedure, then verify all prior `RefreshSession` entries for that admin account have `revokedAt` set so old sessions cannot refresh.
   - Verify Admin TOTP MFA status (`/api/v1/auth/mfa/status`) remains intact or re-confirm enrollment after password change.

---

## 3. Post-Rotation Verification Checklist

- [ ] `GET /api/v1/health` and `GET /api/v1/health/ready` return `200 OK`.
- [ ] Login + `/api/v1/auth/refresh` rotation succeeds on client.
- [ ] No startup `env.js` validation errors in structured server logs.
- [ ] Razorpay Test Mode order creation returns an order ID (`rzp_test_*` key ID only on client).
- [ ] Check `AuditLog` entries and error logs for unexpected `401`/`500` bursts for 15 minutes post-rotation.

---

## 4. Current Rotation Verification Status (`PARTIAL`)

- **Runbook & Session Revocation Controls (`PASS`):** Automated tests confirm password reset, refresh token reuse revocation, and Admin MFA credential re-verification behave securely.
- **External Credential Rotation (`PARTIAL` — Operator Action Required):** External provider credentials (`MONGODB_URI` DB password, `JWT_ACCESS_SECRET`, `OTP_PEPPER`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, S3/Cloudinary/SMTP keys) have **not** been automatically rotated by this repository check; ensure fresh unique secrets are provisioned directly in Render/provider dashboards (especially if any prior dev/test value was ever shared or committed in local dev history).
