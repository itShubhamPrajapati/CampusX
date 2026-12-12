# CampusX Security Incident Response Playbook

This playbook defines containment, evidence preservation, and recovery procedures for CampusX (`client/`, `server/`, MongoDB Atlas, Razorpay Test Mode webhooks, and hosted environments).

---

## 1. Severity Classification

| Severity | Examples | Target Response |
| --- | --- | --- |
| **P0 (Critical)** | Leaked `JWT_ACCESS_SECRET` / `MONGODB_URI` / `RAZORPAY_KEY_SECRET`, unauthorized admin privilege escalation, database corruption | Immediate containment (< 15 min) |
| **P1 (High)** | Repeated refresh-token reuse detections, cross-college access probe succeeding, mass spam/abuse on chat or uploads | Containment (< 1 hr) |
| **P2 (Medium)** | Elevated rate-limit hits (`RATE_LIMIT_EXCEEDED`), Razorpay webhook `401` signature failures, single-college moderation dispute | Triage (< 4 hrs) |
| **P3 (Low)** | Dependency vulnerability advisory (`npm audit`), client CSP violation notice, single user login lockout | Planned patch cycle |

---

## 2. Detection & Telemetry Sources

- **Structured Server Logs (`server/src/utils/logger.js`):** Search JSON logs by `requestId`, `statusCode`, `code`, and `level: "error"`.
- **Immutable Audit Trail (`AuditLog`):**
  - Authentication events: `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_LOGIN_BLOCKED_SUSPENDED`, `AUTH_REFRESH_TOKEN_REUSED`, `AUTH_LOGOUT`, `AUTH_PASSWORD_RESET`.
  - Admin actions: verification approvals/rejections, suspensions, listing/service moderation, dispute resolutions, export downloads.
- **Health Checks:** `GET /api/v1/health/ready` for DB connectivity/topology issues.

---

## 3. Incident Containment Playbooks

### A. Suspected Credential or JWT Secret Compromise (`P0`)
1. Rotate `JWT_ACCESS_SECRET` immediately (see `docs/SECRET_ROTATION_RUNBOOK.md`) and redeploy backend.
2. Revoke all active `RefreshSession` documents (`revokedAt = new Date()`) and open `PasswordResetToken` documents (`usedAt = new Date()`).
3. Inspect `AuditLog` for recent `ADMIN` / `SUPER_ADMIN` actions since suspected compromise time.

### B. Refresh Token Reuse Anomaly (`AUTH_REFRESH_TOKEN_REUSED`) (`P1`)
1. Automatic mitigation already revokes all active `RefreshSession` entries for that user and returns `401 REFRESH_TOKEN_REUSED`.
2. Suspend the impacted account if compromise persists (`accountStatus = "SUSPENDED"`), which also blocks login and password resets (`403 ACCOUNT_SUSPENDED`).

### C. Cross-College Isolation / IDOR Attempt (`P1`)
1. Inspect `requestId` and caller `userId` / `collegeId` on `403 CROSS_COLLEGE_ACCESS` or `403 COLLEGE_SCOPE_REQUIRED` errors.
2. Verify `ADMIN` users have valid `collegeId` references (`npm run repair:admin-college-scope` if demo admin scope drifted; never grant `SUPER_ADMIN` unless authorized).

### D. Razorpay Test Webhook Failures (`P2`)
1. Check `RAZORPAY_WEBHOOK_SECRET` parity between Razorpay Test Mode dashboard and server env.
2. Reconcile affected `Payment` records via authenticated `GET /api/v1/payments/:paymentId/status` without bypassing HMAC checks.
3. Confirm `PAYMENT_PROVIDER` and `RAZORPAY_MODE=test` remain intact (never switch to live keys during college staging/demo).

### E. Abuse / Malicious Upload / Chat Flood (`P1`/`P2`)
1. Suspend the offending student account via Admin Governance (`/admin/users`), immediately blocking new logins, password resets, and verified marketplace routes.
2. Preserve related `AuditLog`, `Report`, `Booking` / `ServiceOrder`, and `Conversation` records (do not delete `AuditLog` entries; pre-hooks forbid mutation).

---

## 4. Evidence Preservation & Postmortem

1. Capture redacted JSON log extracts around the `requestId` window and export relevant `AuditLog` entries before making state repairs.
2. Take a logical `mongodump` snapshot prior to any manual database intervention (`docs/DATABASE_BACKUP_AND_RECOVERY.md`).
3. Record timeline, root cause, affected college/accounts, control added, and regression test added in `docs/IMPLEMENTATION_LOG.md`.

---

## 5. Monitoring & Alerting Readiness (`PARTIAL`)

- **Implemented in Code (`PASS`):** Redacted structured JSON logs (`logger.js`), `requestId` correlation (`requestContext.js`), `GET /api/v1/health`, and `GET /api/v1/health/ready` (`503` when DB unavailable).
- **External Provider Setup (`PARTIAL` — Pending Live Hosting):** An external uptime monitor (e.g., Render Health Alerts / Better Stack / UptimeRobot polling `/api/v1/health/ready`) and log-based 5xx / `RATE_LIMIT_EXCEEDED` / webhook-failure alerting sink have **not** yet been configured on a hosted deployment.
