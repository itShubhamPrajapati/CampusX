# CampusX Privacy Notice & Consent Architecture (DPDP Sec 5–6, Rule 3)

**Project:** CampusX ("Rent. Share. Earn. Connect.")  
**Version Baseline:** `1.0.0` (`PrivacyNotice`)  
**Scope:** Purpose-specific consent lifecycle, standalone itemized notices, re-consent rules, withdrawal parity, and Section 9 children's safeguards.

---

## 1. Notice Framework (`PrivacyNotice`)

Under **Section 5** of the DPDP Act, 2023 and **Rule 3** of the DPDP Rules, 2025 (scheduled to commence 13 May 2027, implemented proactively):
- Notices are **standalone** (dedicated `/privacy` page and inline collection summaries), never buried inside Terms and Conditions.
- Each notice version is **immutable** once published (`version`, `effectiveFrom`, `isCurrent`, `materialChangeRequiredReconsent`).
- Publishing a new notice marks prior notices `isCurrent = false` without mutating or deleting historical notice versions.
- Every notice includes:
  1. Itemized categories of personal data collected (`fullName`, `email`, `studentId`, `department`, `academicYear`, transaction/order artifacts, private evidence/deliverables, chat messages).
  2. Specific processing purposes & services enabled.
  3. Lawful basis (`Consent`, `Legitimate Use / Sec 7`, `Legal / Security Obligation`).
  4. Instructions on exercising Data Principal rights (Access, Correction, Erasure, Grievance, Nomination) & withdrawing consent.
  5. Grievance Officer / Data Fiduciary contact details (`DPDP_DPO_NAME`, `DPDP_DPO_EMAIL`) and DPBI complaint notice.

---

## 2. Purpose Registry & Lawful Basis Mapping

CampusX forbids bundled "one-checkbox-for-everything" consent and forbids pre-checked optional marketing toggles.

| Purpose Key | Display Name | Required for Core Service? | Primary Lawful Basis | Withdrawal Behavior | Re-Consent on Material Update? |
|---|---|---|---|---|---|
| `CORE_ACCOUNT_AND_COLLEGE_VERIFICATION` | Campus Account & Student Verification | Yes (to hold an active CampusX account) | Consent (Sec 6) + Voluntary Campus Onboarding | Cannot hold verified account if withdrawn; directs student cleanly to one-step Account Deletion / Erasure workflow instead of retaining unauthorized processing | Yes |
| `MARKETPLACE_LISTINGS_AND_TRANSACTIONS` | Rental Bookings, Service Orders & Handover Processing | Yes (for marketplace transactions) | Consent (Sec 6) + Contractual Performance / Deposit Ledger | Blocks creating new rentals/bookings/orders when withdrawn; **preserves existing financial/booking/ledger records under statutory retention** | Yes |
| `PEER_CHAT_AND_NOTIFICATIONS` | Peer Transaction Messaging & Operational Alerts | Optional (for optional non-essential alerts; required only inside active transaction chat) | Consent (Sec 6) | Pauses optional non-mandatory notifications; core security/order alerts remain governed by Sec 7 / security obligations | Yes |
| `PUBLIC_STUDENT_REPUTATION_PROFILE` | Public Skills Showcase & Profile Bio Highlighting | **No (Strictly Optional, unchecked by default)** | Explicit Consent (Sec 6) | Immediately hides optional Service Provider showcase bio/availability from peer discovery without harming core account access | Yes |
| `PLATFORM_SERVICE_UPDATES_EMAIL` | Campus Announcements & Product Update Emails | **No (Strictly Optional, unchecked by default)** | Explicit Consent (Sec 6) | Immediately stops non-transactional update emails without affecting OTP, security, or payment receipts | Yes |
| `SAFETY_MODERATION_AND_DISPUTES` | Fraud Prevention, Abuse Reports, Disputes & Security Logs | Mandatory platform safeguard | Legal/Security Safeguards & Legitimate Uses (Sec 7 / Sec 8(5) / Rule 6) | **Cannot be opted out while holding an account**; UI clearly explains legal retention & safety boundary (Rule 6 1-year log floor + open dispute preservation) | Notice-only |

---

## 3. Withdrawal Parity & Persistence Rules

- **No localStorage-only consent:** All consent grants, re-consents, and withdrawals persist in MongoDB (`ConsentRecord`) keyed uniquely by `(userId, purposeKey)` with an append-only `events` audit trail (`action`, `noticeVersion`, `collectionMethod`, `timestamp`, `reason`, `actorId`).
- **Comparable Withdrawal Effort:** Any optional consent granted via UI toggle or registration is withdrawable in one action via `/dashboard/privacy` (`POST /api/v1/privacy/consents/withdraw`).
- **Unauthorized Processing Guard:** Service layers check consent before non-mandatory features (e.g., publishing/exposing `ServiceProviderProfile` showcase bio when `PUBLIC_STUDENT_REPUTATION_PROFILE` is withdrawn; future bulk update mailers checking `PLATFORM_SERVICE_UPDATES_EMAIL`).

---

## 4. Children's Data & Age Handling (Section 9, Rules 10–11)

- DPDP Section 2(f) defines a child as anyone **under 18 years of age**. College email verification does **not** prove age >= 18 (e.g. 17-year-old first-year students).
- **Safe Default Feature Flag (`DPDP_CHILDREN_MODE_ENABLED=false`, `DPDP_ALLOW_UNDER_18_REGISTRATION=false`):**
  - CampusX does **not** collect government ID documents (Aadhaar/PAN/Passport) for ad-hoc age verification.
  - While feature flags are `false`, child/parental onboarding flows remain disabled for production users and CampusX requires honest adult self-declaration during audited rollout pending legal counsel approval of Rules 10–11 verifiable parental consent (e.g. DigiLocker / institutional parent verification).
  - When enabled in future/tests, `ParentalConsentRecord` strictly locks `trackingProhibited: true`, `behavioralMonitoringProhibited: true`, and `targetedAdsProhibited: true` per Section 9(3).
