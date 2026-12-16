# CampusX Personal Data Flow Architecture

**Project:** CampusX ("Rent. Share. Earn. Connect.")  
**Audit Date:** 2026-12-16  
**Branch:** `feature/campusx-dpdp-compliance`

---

## 1. End-to-End Personal Data Flow Diagram

```mermaid
flowchart TD
    Student["Student / Data Principal (Browser - React SPA)"]
    Admin["College Admin / Privacy Reviewer / Super Admin"]
    API["Express API Server (Render) - JWT Auth, Zod Validation, Sanitizer, Rate Limits"]
    Mongo[("MongoDB Atlas (Primary Data Store - 25+ Collections)")]
    Mail["SMTP / Nodemailer Provider (Transactional Email & OTPs)"]
    Cloudinary["Cloudinary (PUBLIC Marketplace & Portfolio Images ONLY)"]
    PrivateStore["AWS S3 / Cloudflare R2 (PRIVATE Dispute Evidence & Service Deliverables)"]
    Razorpay["Razorpay Test Mode Gateway (Checkout JS + REST + Signed Webhooks)"]
    AuditLogs["Immutable AuditLog Collection & Redacted JSON Logs"]

    Student -->|"HTTPS + Bearer JWT (in memory) + HttpOnly refresh cookie"| API
    Admin -->|"HTTPS + Bearer JWT + Optional TOTP MFA"| API

    API -->|"Read/Write Student Profiles, Bookings, Orders, Chat, Privacy Consents & Requests"| Mongo
    API -->|"Verification OTPs, Password Resets, Account Decisions, Erasure Alerts"| Mail
    API -->|"Listing & Portfolio Image Binaries (public URLs)"| Cloudinary
    API -->|"Private Dispute Evidence & Service Deliverables (no public URL; 30-300s signed URL or authorized stream)"| PrivateStore
    API -->|"Order Receipt, Amount, Booking/Order Ref Notes (Test Mode)"| Razorpay
    Razorpay -->|"HMAC-Verified Webhooks (payment.captured / failed / refund)"| API
    API -->|"Security & Governance Events (Rule 6 >= 1 year)"| AuditLogs
    AuditLogs --> Mongo
```

---

## 2. Critical Trust Boundaries & Controls

1. **Client Browser -> Express API (`Render`):**
   - Access tokens reside exclusively in React memory (`AuthContext.jsx`); refresh tokens reside in `HttpOnly`, `SameSite`, `Secure` cookies scoped to `/api/v1/auth`.
   - `localStorage` and `sessionStorage` are completely unused (`0` occurrences).
   - No client-side tracking pixels or third-party analytics scripts are loaded.
2. **CampusX API -> Public Object Storage (`Cloudinary`):**
   - Strictly limited to intentional public listing/portfolio showcase photos (`RentalItem`, `Service`, `ServiceProviderProfile`).
   - Private dispute evidence, student verification details, and service deliverables are **prohibited** from Cloudinary (`storage.service.js`).
3. **CampusX API -> Private Object Storage (`S3 / R2` or isolated local `private_uploads/`):**
   - `Dispute` evidence and `ServiceOrder` reference/delivery files are written with `Cache-Control: private, no-store` and served strictly after ownership + college-scope authorization via `GET /api/v1/disputes/:id/evidence/:evidenceId` or `GET /api/v1/service-orders/:id/files/:fileId`.
4. **CampusX API -> Payment Gateway (`Razorpay Test Mode`):**
   - CampusX never collects or stores card numbers, CVVs, UPI PINs, or net-banking credentials.
   - Only `amountPaise`, `currency`, `orderReceipt`, and internal reference IDs (`paymentId`, `bookingId` or `serviceOrderId`, `collegeId`) are sent to Razorpay Test Mode; webhook authenticity is enforced via HMAC SHA-256 over raw body.
5. **Multi-Tenant Campus Boundary (`collegeId`):**
   - Student marketplace data, profiles, listings, bookings, orders, chat, and college-admin governance are partitioned by `collegeId`.
   - Phase 8 audit identified fail-open `ADMIN` checks on 5 non-`/admin` routes if `adminUser.collegeId` were ever `null` — remediated in this branch to fail closed (`403 ADMIN_COLLEGE_SCOPE_REQUIRED`).
6. **DPDP Lifecycle Flow (Implemented on `feature/campusx-dpdp-compliance`):**
   - **Notice & Consent:** Versioned `PrivacyNotice` -> purpose-specific `ConsentRecord` persisted server-side with immutable event history.
   - **Data Principal Rights:** Authenticated `DataPrincipalRequest` / `PrivacyGrievance` / `DataNomination` -> ownership check -> scoped Privacy Admin workflow -> export/correction/erasure/legal-hold resolution -> `AuditLog`.
   - **Retention & Deletion:** `RetentionPolicyRule` evaluation -> Legal Hold & Financial/Audit Floor guards -> MongoDB cleanup + Cloudinary/S3 asset deletion + `VendorDeletionTask` tracking -> PII-free `RetentionJobRun` audit.
   - **Incident Response:** `BreachIncident` creation -> containment & impact review -> immediate + 72-hour DPBI SLA tracking -> human-approved notification record (never automated external blast).
