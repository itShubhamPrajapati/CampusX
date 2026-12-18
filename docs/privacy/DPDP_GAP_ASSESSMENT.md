# CampusX DPDP Act 2023 + Rules 2025 Gap Assessment

**Audit Date:** 2026-12-16  
**Branch:** `feature/campusx-dpdp-compliance`  
**Legal Framework Reference:**
- Digital Personal Data Protection Act, 2023 ("DPDP Act")
- Digital Personal Data Protection Rules, 2025, G.S.R. 846(E) notified **13 November 2025** + Corrigendum G.S.R. 892(E) dated **10–11 December 2025**

---

## 1. Official Phased Commencement Separation (Rule 1)

CampusX explicitly separates statutory provisions already in force from obligations scheduled to commence later:

| Phase | Official Gazette Effective Date | Provisions Covered | CampusX Implementation Stance |
|---|---|---|---|
| **Phase I — Immediate** | **13 November 2025** | Rules 1, 2, and 17–21 (definitions & Data Protection Board of India establishment/digital office) | Reference DPBI complaint & escalation details cleanly in notices/grievances. |
| **Phase II — 12 Months** | **13 November 2026** | Rule 4 (Registration & obligations of Consent Managers) | Feature-flagged (`DPDP_CONSENT_MANAGER_INTEGRATION_ENABLED=false`) pending external Consent Manager onboarding/review. |
| **Phase III — 18 Months** | **13 May 2027** | Rules 3, 5–16, 22–23 (Notice, Security Safeguards, Breach Notification, Retention/Erasure, Children's Verifiable Parental Consent, Rights, Grievance Redressal, Significant Data Fiduciary obligations, Appeals) | Core technical controls implemented early as proactive privacy-by-design readiness; legally unverified mechanisms (children's VPC, Eighth Schedule translations) remain behind explicit feature flags. |

---

## 2. Prioritized Privacy & Security Gaps Identified During Code Audit

### CRITICAL (`P0`) — Direct PII Exposure & Tenant Isolation Bugs

1. **Counterparty & Admin `email` Leakage in Transaction/Dispute APIs**
   - *Code Evidence:* `dispute.service.js`, `deposit.service.js`, and `payment.service.js` populate `'email'` inside `SAFE_USER_POPULATE` / `USER_REF_SELECT`, while `Dispute.js`, `DepositHold.js`, `DepositLedgerEntry.js`, and `Payment.js` `formatRef` helpers spread `...val`.
   - *Impact:* Renter/owner API responses expose the other student's and resolving admin's institutional `email` unnecessarily (violating data minimization and Section 8(5) safeguards).
   - *Fix Planned:* Strip `'email'` from counterparty/admin populated references in disputes, deposits, and payments; expose only `id`, `fullName`, `role`, `department`, `profileImage`.

2. **Fail-Open `ADMIN` Scope on 5 Non-`/admin` Services**
   - *Code Evidence:* `serviceOrder.service.js`, `payment.service.js`, `razorpay.service.js`, and `deposit.service.js` check `if (user.role === 'ADMIN' && user.collegeId && ...)` rather than rejecting `ADMIN` with missing `collegeId`.
   - *Impact:* An `ADMIN` missing a `collegeId` would bypass college isolation on private order files, payment details, refunds, and deposit ledgers.
   - *Fix Planned:* Fail closed with `403 ADMIN_COLLEGE_SCOPE_REQUIRED` whenever `user.role === 'ADMIN'` lacks a valid `collegeId`.

3. **Unrestricted Privacy Access Across All `ADMIN` Users**
   - *Code Evidence:* All `/api/v1/admin/*` routes treat every `ADMIN` equally for governance actions.
   - *Impact:* DPDP least-privilege requires restricting Data Principal rights, breach incidents, retention execution, and vendor management to dedicated privacy-authorized reviewers (`SUPER_ADMIN` or explicit `privacyPermissions`), rather than giving every college moderator blanket access.
   - *Fix Planned:* Introduce granular `User.privacyPermissions` enforced on all `/api/v1/admin/privacy/*` endpoints and audited via `AuditLog`.

---

### HIGH (`P1`) — Missing Core DPDP Statutory Workflows

4. **No Standalone Versioned Privacy Notice (Section 5 / Rule 3)**
   - *Gap:* No `/privacy` notice page, no footer links, no itemized data/purpose notice versions, and `Register.jsx` bundles acknowledgment only into a single `termsAccepted` checkbox.
   - *Fix Planned:* Implement immutable `PrivacyNotice` versions, public `/api/v1/privacy/notices/current` & `/history`, `/privacy` UI page, and standalone collection notice on signup.

5. **No Server-Persisted Purpose-Specific Consent Management (Section 6)**
   - *Gap:* Consent is not recorded per user and purpose with notice version, timestamp, collection method, and comparable one-click withdrawal.
   - *Fix Planned:* Implement `ConsentRecord` + audit history, optional toggles (unchecked by default), re-consent prompts on material notice updates, and withdrawal endpoints.

6. **No Data Principal Rights & Grievance Center (Sections 11–14, Rule 14)**
   - *Gap:* Verified students have no way to request a summary/JSON export of personal data + processor disclosures (Sec 11), request correction/erasure/account deletion (Sec 12), register a privacy grievance with configurable SLA <= 90 days (Sec 13 / Rule 14(3)), or nominate a representative for incapacity/death (Sec 14).
   - *Fix Planned:* Implement Privacy Center (`/dashboard/privacy`) + Admin Privacy Queue (`/admin/privacy`), full request/grievance/nomination models, SLA tracking, and export generator.

7. **No Retention Schedule, Automated Cleanup, or Legal Hold Engine (Section 8(7), Rule 6(1)(e), Rule 8)**
   - *Gap:* None of the 25 models define TTL or retention cleanup; expired `EmailOTP`, `PasswordResetToken`, `RefreshSession`, `HandoverToken`, and old `Notification` docs remain forever; no `legalHold` lock prevents erasure during open disputes/fraud investigations; no automated Cloudinary/S3 cleanup on account/data erasure.
   - *Fix Planned:* Add `RetentionPolicyRule`, `RetentionJobRun`, `VendorDeletionTask`, `User.privacyPreferences.legalHold`, safe scheduled idempotent purge job, and explicit financial/audit floor protection (`AuditLog >= 365 days`).

8. **Under-18 Children's Data Handling Gap (Section 9, Rules 10–11)**
   - *Gap:* BSc first-year students can be 17 years old; college email verification does **not** prove age >= 18; no age declaration or verifiable parental consent workflow exists.
   - *Fix Planned:* Implement age-handling + `ParentalConsentRecord` architecture (zero tracking/behavioral monitoring/targeted ads for minors) gated behind `DPDP_CHILDREN_MODE_ENABLED=false` & `DPDP_ALLOW_UNDER_18_REGISTRATION=false` until approved by legal counsel.

9. **No Personal Data Breach Management Module (Section 8(6), Rule 7)**
   - *Gap:* `docs/INCIDENT_RESPONSE.md` is markdown-only; no structured DB incident tracker, 72-hour DPBI detailed report deadline tracker, or human-reviewed notification decision workflow exists.
   - *Fix Planned:* Implement `BreachIncident` model, Admin Incident UI/APIs, SLA tracking, and review-gated notification recording (never auto-sending external notifications).

---

### MEDIUM (`P2`) — Logging Hygiene, Processor Governance & Documentation

10. **Error-Handler URL Query-String Logging & Incomplete Log Redaction**
    - *Code Evidence:* `errorHandler.js` logs `_req?.originalUrl` verbatim (could contain query params such as reset `?token=...` or `?code=...`); `logger.js` redaction list lacks `email`, `studentId`, `mfaChallengeToken`, `recoveryCodes`, `otpAuthUri`.
    - *Fix Planned:* Strip query strings in `errorHandler.js` and extend `SENSITIVE_KEYS` in `logger.js`.

11. **Missing Third-Party Processor Register & Deletion Coordination**
    - *Gap:* No vendor/processor database register recording MongoDB Atlas, Render, Cloudinary, S3/R2, Razorpay, and SMTP data sharing, DPA status, regions, and deletion tasks.
    - *Fix Planned:* Implement `VendorProcessor` + `VendorDeletionTask` models, idempotent seeders, and Admin Vendor Register UI (`PENDING_LEGAL_REVIEW` honest status until contracts verified).

---

### LOW (`P3`) — Future Phased / Localization Items (Feature-Flagged)

12. **Rule 4 Consent Manager Integration (`13 Nov 2026`) & Eighth Schedule Indian Language Notices**
    - *Fix Planned:* Explicitly documented as `PARTIAL / FEATURE-FLAGGED` (`DPDP_CONSENT_MANAGER_INTEGRATION_ENABLED=false`, `DPDP_REGIONAL_LANGUAGE_UI_ENABLED=false`) in `LEGAL_REVIEW_CHECKLIST.md`.
