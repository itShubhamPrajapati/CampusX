# CampusX DPDP Compliance & Legal Review Checklist

**Project:** CampusX ("Rent. Share. Earn. Connect.")  
**Branch:** `feature/campusx-dpdp-compliance`  
**Disclaimer:** *Implementing technical software controls (notices, consent persistence, rights queues, retention jobs, security hardening, and registers) demonstrates engineering readiness but does **NOT** constitute formal legal compliance. Final determinations must be made by qualified Indian privacy counsel.*

---

## 1. Status Matrix (Implemented vs. Partial / Legally Unreviewed)

| Area | Legal Provision | Technical Status | Commencement Date | Notes / Remaining Legal or Operational Action |
|---|---|---|---|---|
| **Standalone Versioned Privacy Notice** | DPDP Sec 5, Rule 3 | **Implemented** | **13 May 2027** (Rules) | Standalone `/privacy` page, immutable `PrivacyNotice` versions, signup summary. *Counsel review required on exact wording & Eighth Schedule translations.* |
| **Eighth Schedule Language Selection** | DPDP Sec 5(3) / Sec 6(3) | **Feature-Flagged (`false`)** | **13 May 2027** | `DPDP_REGIONAL_LANGUAGE_UI_ENABLED=false`. UI displays English; certified translations in all 22 Eighth Schedule languages pending localization budget/review. |
| **Purpose-Specific Consent & Withdrawal** | DPDP Sec 6 | **Implemented** | **13 May 2027** | Server-side `ConsentRecord` + immutable event history, optional toggles unchecked by default, easy withdrawal & re-consent trigger. |
| **Consent Manager Integration** | DPDP Sec 6(7)-(9), Rule 4 | **Feature-Flagged (`false`)** | **13 November 2026** | `DPDP_CONSENT_MANAGER_INTEGRATION_ENABLED=false`. External DPBI-registered Consent Manager interoperability API not yet connected. |
| **Legitimate Uses Boundary** | DPDP Sec 7 | **Implemented (Technical Mapping)** | **13 May 2027** | Security logs, fraud reports, disputes, and financial ledger entries clearly separated from optional consent withdrawal. *Counsel sign-off needed on exact Sec 7(a)/(g) boundaries.* |
| **Data Principal Rights (Access, Correction, Erasure, Nomination)** | DPDP Sec 11, 12, 14 | **Implemented** | **13 May 2027** | Authenticated `/dashboard/privacy` Privacy Center, machine-readable JSON export + processor disclosure, correction, account deletion/erasure, legal holds, Sec 14 nomination. |
| **Grievance Redressal Mechanism** | DPDP Sec 13, Rule 14 | **Implemented** | **13 May 2027** | `PrivacyGrievance` workflow with configurable SLA (`DPDP_GRIEVANCE_SLA_DAYS=30`, capped `<= 90` days per Rule 14(3)) and DPBI escalation info. |
| **Children's Data (<18) & Verifiable Parental Consent** | DPDP Sec 2(f), Sec 9, Rules 10–11 | **Implemented Behind Feature Flag (`false`)** | **13 May 2027** | `DPDP_CHILDREN_MODE_ENABLED=false`, `DPDP_ALLOW_UNDER_18_REGISTRATION=false`. College emails do not prove age >= 18; DigiLocker/guardian KYC & institutional policy require counsel review before enabling. |
| **Reasonable Security Safeguards & 1-Year Log Floor** | DPDP Sec 8(5), Rule 6(1)(e) | **Implemented** | **13 May 2027** | Fixed counterparty email leakage, fail-closed admin scope, redacted query-free error logs, private S3/R2 signing, `AuditLog` >= 365-day preservation floor. |
| **Retention & Deletion Engine** | DPDP Sec 8(7), Rule 8 & 3rd Schedule | **Implemented** | **13 May 2027** | Idempotent retention engine, legal holds, Cloudinary/S3 cleanup, `VendorDeletionTask` tracking, `RetentionJobRun` PII-free logs. *Counsel review needed on tax/contract periods.* |
| **Breach Notification Workflow** | DPDP Sec 8(6), Rule 7 | **Implemented (Internal)** | **13 May 2027** | `BreachIncident` model + 72h DPBI countdown + manual approval gate (zero auto-send). External DPBI submission requires registered portal process. |
| **Third-Party Processor Governance** | DPDP Sec 8(2) | **Implemented Register (`PENDING_LEGAL_REVIEW`)** | **13 May 2027** | `VendorProcessor` + `VendorDeletionTask`. Signed DPAs & cross-border transfer verification (Sec 17) pending vendor contracts. |
| **Admin Least-Privilege & DPO RBAC** | DPDP Sec 8(5) | **Implemented** | **13 May 2027** | Granular `User.privacyPermissions` restricts college-scoped privacy requests, grievances & incidents from non-authorized `ADMIN`s; platform-global mutations (notice versions, retention rules/runs, vendor register) are `SUPER_ADMIN`-only. |

---

## 2. Outstanding Legal Decisions Required Before Production Launch

1. **Indian Privacy Counsel Review:** Confirm exact notice wording, Section 7 legitimate use basis vs Section 6 consent split, and whether CampusX (or host institution) acts as Data Fiduciary.
2. **Under-18 Enrollment Policy:** Decide whether to contractually/operationally restrict CampusX strictly to 18+ college students or integrate Rule 10–11 DigiLocker / Virtual Token verifiable parental consent before enabling `DPDP_CHILDREN_MODE_ENABLED=true`.
3. **Eighth Schedule Languages:** Commission certified translations for `PrivacyNotice` versions where required prior to **13 May 2027**.
4. **Statutory Financial / Tax Retention:** Confirm exact retention duration (`2555` days / 7 years vs institutional rule) for `Payment`, `Booking`, `ServiceOrder`, and `DepositLedgerEntry`.
5. **Cross-Border Transfers & Vendor DPAs:** Execute DPAs with MongoDB Atlas, Render, Cloudinary, Cloudflare R2/AWS S3, Razorpay, and SMTP provider; verify hosting regions against Central Government notifications under Section 17.
6. **Designated Grievance Officer / DPO:** Appoint named individual/email for `DPDP_DPO_NAME` and `DPDP_DPO_EMAIL`.

---

## 3. Deployment, Environment Variables & Migration Notes

- **Required New Optional Env Vars** (safe defaults provided for dev/test):
  - `DPDP_DPO_NAME`, `DPDP_DPO_EMAIL`
  - `DPDP_GRIEVANCE_SLA_DAYS` (`1..90`, default `30`)
  - `DPDP_RIGHTS_SLA_DAYS` (`1..90`, default `30`)
  - `DPDP_BREACH_DPBI_HOURS` (`1..72`, default `72`)
  - `DPDP_SECURITY_LOG_RETENTION_DAYS` (`365..3650`, default `365`)
  - `DPDP_INACTIVITY_ERASURE_DAYS` (`90..3650`, default `1095`)
  - `DPDP_ERASURE_PRE_NOTICE_HOURS` (`24..168`, default `48`)
  - `DPDP_CHILDREN_MODE_ENABLED` (`false`), `DPDP_ALLOW_UNDER_18_REGISTRATION` (`false`), `DPDP_REQUIRE_SIGNUP_PRIVACY` (`false` in development/test, `true` in staging/production)
  - `DPDP_CONSENT_MANAGER_INTEGRATION_ENABLED` (`false`), `DPDP_REGIONAL_LANGUAGE_UI_ENABLED` (`false`)
  - `DPDP_AUTO_RETENTION_JOB_ENABLED` (`false` default; set `true` only after verifying retention rules)
- **Seeding / Migration:** Idempotent seed helpers initialize default `PrivacyNotice` (`1.0.0`), `RetentionPolicyRule` (14 categories), and `VendorProcessor` (6 vendors) safely without overwriting existing records or breaking live data.
