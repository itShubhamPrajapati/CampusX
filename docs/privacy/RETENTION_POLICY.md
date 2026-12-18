# CampusX Data Retention, Erasure & Legal-Hold Policy

**Effective Baseline:** Technical configuration enforced by `RetentionPolicyRule` & `RetentionJobRun`  
**Audit Date:** 2026-12-16  
**Governing Provisions:** DPDP Act 2023 Section 8(7), Rule 6(1)(e) (1-year log retention floor), Rule 8 & Third Schedule (configurable inactivity/48h pre-notice; note Third Schedule scope below).

---

## 1. Guiding Retention Principles

1. **Purpose Limitation & Minimization:** Ephemeral security artifacts (`EmailOTP`, `PasswordResetToken`, revoked `RefreshSession`) must not live indefinitely in MongoDB.
2. **Minimum Security Log Floor (Rule 6(1)(e)):** System access, authentication, and governance audit logs (`AuditLog`) are immutable (`pre` hooks reject update/delete) and retained for a **minimum of 365 days (`DPDP_SECURITY_LOG_RETENTION_DAYS >= 365`)**.
3. **Mandatory Preservation Over Consent Withdrawal:** Financial transactions (`Payment`, `Refund`, `DepositHold`, `DepositLedgerEntry`), active `Booking`/`ServiceOrder` obligations, open `Dispute` records/evidence, and safety `Report` records are **NOT** purged when a student withdraws optional consent or requests erasure before statutory/dispute expiry. Accounts under active investigation or open disputes enter `LEGAL_HOLD` (`User.privacyPreferences.legalHold.active = true`), preserving required records while anonymizing non-essential profile data when legally permissible.
4. **Third Schedule Applicability Note:** DPDP Rules 2025 Rule 8(3) + Third Schedule 3-year inactivity deletion + 48-hour pre-erasure notice targets large classes of entities (e.g., threshold e-commerce, gaming, social media). CampusX is a college peer marketplace below those user thresholds, so CampusX configures `DPDP_INACTIVITY_ERASURE_DAYS=1095` and `DPDP_ERASURE_PRE_NOTICE_HOURS=48` as policy-configurable fields rather than claiming statutory Third Schedule classification without legal counsel confirmation.
5. **Idempotent, Safe-to-Retry Execution:** Retention runs use atomic criteria and log counts into `RetentionJobRun` without storing personal email/name snapshots inside job logs.

---

## 2. Retention Schedule by Data Category

| Category Key | Collection(s) | Default Retention | Legal Minimum Floor | Action on Expiry | Legal Hold Exempt? | Statutory / Operational Basis |
|---|---|---|---|---|---|---|
| `email_otp` | `EmailOTP` | **7 days** after `expiresAt` | 0 days | Permanent Delete | Yes (ephemeral) | Security hygiene & minimization |
| `password_reset_token` | `PasswordResetToken` | **7 days** after `expiresAt` | 0 days | Permanent Delete | Yes (ephemeral) | Security hygiene & minimization |
| `refresh_session` | `RefreshSession` | **30 days** after `expiresAt` / `revokedAt` | 0 days | Permanent Delete | Yes (session metadata) | Session security minimization |
| `handover_token` | `HandoverToken` | **180 days** post-expiry/consumption | 90 days | Permanent Delete (if booking completed & not disputed) | **No** (preserved if dispute/hold active) | Handover dispute evidence |
| `notifications` | `Notification` | **180 days** after creation | 0 days | Permanent Delete | Yes | Operational inbox hygiene |
| `chat_messages` | `Conversation`, `Message` | **730 days** (2 years) post last activity | 180 days | Anonymize message body (`[Removed under retention policy]`) unless open report/dispute | **No** | Safety & dispute context |
| `service_order_files` | `ServiceOrder` private files (`S3/R2`/local) | **365 days** after `COMPLETED`/`CANCELLED`/`EXPIRED` | 90 days | Permanent file deletion (`S3`/local) + `VendorDeletionTask` | **No** | Storage minimization for private deliverables |
| `bookings_and_payments` | `Booking`, `Payment`, `Refund`, `DepositHold`, `DepositLedgerEntry`, `RazorpayWebhookEvent` | **2555 days** (7 years) | 2555 days *(configurable pending tax counsel)* | Archive Lock / Anonymize user display links only after financial floor | **No** (never erased early) | Accounting, tax, chargeback & ledger integrity |
| `disputes_and_evidence` | `Dispute` + private evidence | **1095 days** (3 years) after final resolution | 365 days | Delete evidence binaries + redact narrative when unheld | **No** (blocked while open or held) | Fraud & legal claims defense |
| `reviews_and_reports` | `Review`, `Report` | **1095 days** (3 years) | 365 days | Anonymize reporter/reviewer ref on account erasure; retain safety metadata | **No** | Anti-abuse & marketplace trust |
| `audit_and_security_logs` | `AuditLog` | **730 days** (2 years) | **365 days (Rule 6(1)(e))** | Immutable inside 365-day floor; manual archive only after counsel sign-off | **No** | DPDP Rule 6(1)(e) mandatory 1-year log preservation |
| `user_account_inactive` | `User`, `ServiceProviderProfile`, `RentalItem`, `Service` | **1095 days** (3 years inactivity) or upon valid Erasure Request | Active-booking / Legal Hold check | Soft-lock + **48h pre-notice** -> Anonymize PII (`fullName`, `email`, `studentId`, `profileImage`, `department`) + delete Cloudinary images | **No** | DPDP Sec 12 erasure + configurable inactivity |
| `privacy_requests_and_grievances` | `DataPrincipalRequest`, `PrivacyGrievance`, `ConsentRecord` | **1095 days** (3 years) post-closure | 365 days | Retain compliance proof with minimal identifiers | **No** | Accountability / DPBI audit proof |
| `breach_incidents` | `BreachIncident` | **1825 days** (5 years) post-closure | 365 days | Retain incident governance record without bulk PII | **No** | Regulatory defense & security history |

---

## 3. Backup Lifecycle Documentation

- **MongoDB Atlas Snapshots:** Automated Atlas backups contain point-in-time / daily snapshots (exact retention depends on cluster tier: M0 Free Tier has no automated continuous backup; M10+ supports configurable snapshot retention — verified as operational dependency in `docs/DATABASE_BACKUP_AND_RECOVERY.md`).
- **Backup Erasure Rule:** Live database erasure and Cloudinary/S3 deletion occur immediately when an eligible erasure/retention job runs. Existing encrypted cold backups age out naturally on the backup rotation schedule; if a backup restore is ever executed, a post-restore suppression/re-application checklist (`RetentionJobRun` + anonymized account re-check) must run before exposing restored traffic.
