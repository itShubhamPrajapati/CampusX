# CampusX Personal Data Breach & DPBI Incident Response Plan (DPDP Sec 8(6) & Rule 7)

**Scope:** Governs internal breach logging, containment, impact assessment, human-reviewed notification decisions, and statutory DPDP timelines.  
**Reference:** DPDP Act 2023 Section 8(6); DPDP Rules 2025 Rule 7 (scheduled to commence **13 May 2027**, operationalized early via `/admin/privacy` Breach Management).

---

## 1. Statutory Notification Rules (Rule 7 — Strictly Human-Reviewed)

Upon becoming aware of any **personal data breach** (unauthorized processing, accidental disclosure, acquisition, sharing, use, alteration, destruction, or loss of access compromising confidentiality, integrity, or availability of personal data):

1. **Intimation Without Delay (`dpbiInitialDueAt`):**
   - Notify the **Data Protection Board of India (DPBI)** and each **affected Data Principal** without delay upon awareness, describing the breach nature, likely consequences, mitigation steps taken, contact details of the DPO/Grievance Officer, and protective actions the student can take.
2. **Detailed Update Within 72 Hours (`dpbiDetailedDueAt`):**
   - Within **72 hours** of becoming aware (`DPDP_BREACH_DPBI_HOURS=72`, configurable), submit an updated detailed report to DPBI containing broad facts, root cause, categories & volume of personal data affected, mitigation steps taken/proposed, and findings regarding responsible actors (or request an extension if investigation continues).
3. **CRITICAL SAFETY GUARD — NO AUTOMATED EXTERNAL DISPATCH:**
   - CampusX **never** automatically emails DPBI or bulk-notifies students when an incident is logged. External notification status requires explicit `APPROVED_FOR_MANUAL_DISPATCH` sign-off by a `SUPER_ADMIN` or explicitly authorized Privacy Officer (`privacyPermissions.canManageIncidents`), and every dispatch record is appended immutably to `notificationHistory` and `AuditLog`.

---

## 2. Internal Workflow in CampusX (`BreachIncident`)

1. **Detect & Create (`DETECTED`):** Record detection timestamp, category (`UNAUTHORIZED_ACCESS`, `CREDENTIAL_COMPROMISE`, `CROSS_COLLEGE_EXPOSURE`, `STORAGE_MISCONFIGURATION`, `VENDOR_BREACH`, `ACCIDENTAL_DISCLOSURE`, `OTHER`), severity, affected systems, and data categories (avoiding bulk PII dumps inside the incident document).
2. **Contain (`CONTAINING`):** Execute `docs/INCIDENT_RESPONSE.md` containment steps (revoke `RefreshSession`s, rotate `JWT_ACCESS_SECRET` / vendor keys, suspend compromised accounts, lock affected buckets).
3. **Assess & Investigate (`INVESTIGATING`):** Assign responsible reviewer, estimate impacted Data Principals count, document Rule 6 log findings (`AuditLog` retained >= 365 days).
4. **Notification Decision (`NOTIFICATION_PENDING_APPROVAL` -> `NOTIFIED`):** Reviewer + approving Privacy Lead explicitly record whether DPBI and affected Data Principals must be notified (`notifyDpbi`, `notifyPrincipals`, `decisionRationale`).
5. **Remediate & Close (`REMEDIATED` -> `CLOSED`):** Capture permanent corrective engineering fix and lessons learned.
