<div align="center">

<a href="https://campusx-frontend-pfvi.onrender.com/">
  <img src="./docs/assets/readme/campusx-hero-banner.svg" alt="CampusX — Rent. Share. Earn. Connect. monochrome project hero banner" width="100%" />
</a>

<br />
<br />

# CampusX

### Rent. Share. Earn. Connect.

**A college-exclusive peer-to-peer equipment rental and student micro-services marketplace connecting verified campus communities through date-locked bookings, QR-verified handovers, virtual security deposit ledgers, real-time chat, and Razorpay Test Mode checkout.**

<br />

[![CampusX CI](https://github.com/itShubhamPrajapati/CampusX/actions/workflows/ci.yml/badge.svg)](https://github.com/itShubhamPrajapati/CampusX/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-22.24.0-111111?style=flat-square&logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-18.3-111111?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6.4-111111?style=flat-square&logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-111111?style=flat-square&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20%2F%20Mongoose%209-111111?style=flat-square&logo=mongodb&logoColor=white)
![Razorpay Test Mode](https://img.shields.io/badge/Payments-Razorpay%20TEST%20MODE-000000?style=flat-square)

<br />

[Live Frontend Demo](https://campusx-frontend-pfvi.onrender.com/) &nbsp;•&nbsp;
[API Health Endpoint](https://campusx-api-bb74.onrender.com/api/v1/health) &nbsp;•&nbsp;
[GitHub Repository](https://github.com/itShubhamPrajapati/CampusX) &nbsp;•&nbsp;
[Getting Started](#local-installation) &nbsp;•&nbsp;
[Documentation Index](#documentation-index)

</div>

---

> [!IMPORTANT]
> **Academic Demonstration & Payment Notice:** CampusX is a **BSc Computer Science academic project** currently hosted as an academic/staging demonstration. All payments operate strictly via **Simulated Mock Checkout** (`PAYMENT_PROVIDER=mock`) or **Razorpay Standard Checkout TEST MODE ONLY** (`RAZORPAY_MODE=test`). Live money processing, real student payouts, and real bank escrow transfers are intentionally disabled in code and environment validation.

---

## Table of Contents

1. [Overview](#overview)
2. [The Problem and the CampusX Solution](#the-problem-and-the-campusx-solution)
3. [Core Features](#core-features)
4. [Product Modules](#product-modules)
5. [User Roles and Permissions](#user-roles-and-permissions)
6. [Application Screenshots](#application-screenshots)
7. [Application Architecture](#application-architecture)
8. [Technology Stack](#technology-stack)
9. [Authentication and Security](#authentication-and-security)
10. [How the Platform Works](#how-the-platform-works)
11. [Database Design](#database-design)
12. [API Structure](#api-structure)
13. [Project Structure](#project-structure)
14. [Local Installation](#local-installation)
15. [Environment Configuration](#environment-configuration)
16. [Running the Project](#running-the-project)
17. [Testing](#testing)
18. [Deployment](#deployment)
19. [Current Limitations](#current-limitations)
20. [Roadmap](#roadmap)
21. [Contributing](#contributing)
22. [Academic Project Context](#academic-project-context)
23. [Documentation Index](#documentation-index)
24. [License](#license)

---

## Overview

**CampusX** combines two college-scoped marketplaces inside one verified student account:

- **Peer-to-Peer Rental Marketplace:** Verified students list academic, electronics, laboratory, photography, and sports gear for rent (`DRAFT` → `ACTIVE` → `PAUSED` → `ARCHIVED`). Renters search, filter, check conflict-free calendar availability, pay in Test Mode with virtual security deposit holds, and confirm equipment exchange using **QR pickup/return tokens** or **10-character unambiguous manual fallback codes**.
- **CampusX Skills (Micro-Service Marketplace):** Verified students create provider profiles with portfolio showcases and offer fixed-price technical or creative gigs (such as UI design, coding help, poster creation, video editing, or academic formatting). Buyers submit structured requirements, pay in Test Mode, receive private deliverables via expiring signed download URLs, request capped revisions, and leave transaction-verified reviews.

Every marketplace query, chat room, booking, review, and administrative moderation action enforces **strict college-level isolation** (`collegeId`).

---

## The Problem and the CampusX Solution

| Campus Challenge | How CampusX Addresses It |
| :--- | :--- |
| Students often need specialized equipment (calculators, Raspberry Pi kits, DSLRs, lab coats) only for short exams, labs, or club events. | Enables **peer-to-peer daily/weekly rentals** within the same college at student-friendly rates, tracked in integer paise. |
| Expensive equipment owned by seniors or club members sits idle between semesters. | Lets verified owners publish listings with custom deposit rules, blackout dates, and owner-controlled approval workflows. |
| Informal borrowing relies on messy WhatsApp threads with no date conflict locking or return accountability. | Enforces **MongoDB ACID replica-set transactions** over half-open `[startAt, endAt)` date intervals, QR pickup/return verification, and an append-only virtual deposit ledger. |
| Skilled students lack a structured campus space to offer technical/creative services with clear scope and deliverables. | Provides **CampusX Skills** with provider portfolios, structured order milestones, capped revisions, and private deliverable storage (`S3`/`R2` signed URLs or local private store). |
| Public classifieds expose students to anonymous external accounts and cross-campus spam. | Enforces **institutional domain allowlisting**, hashed email OTPs, manual Student ID verification, and college-scoped `ADMIN` governance. |

---

## Core Features

### Student & Campus Trust
- **College Domain Verification:** Matches registration emails against active `College` allowlist domains (supporting `.ac.in`, `.edu.in`, and custom Indian institutional domains without assuming `.edu` only), with optional manual verification fallback.
- **Email OTP & Account Approval:** 6-digit HMAC/pepper-hashed OTP verification followed by Student ID submission (`NOT_SUBMITTED` → `PENDING_VERIFICATION` → `VERIFIED` / `REJECTED`).
- **Role & Tenant Isolation:** Strict enforcement across `STUDENT`, college-scoped `ADMIN`, and platform-wide `SUPER_ADMIN`.

### Rental Marketplace
- **Catalog & Media:** Up to 5 equipment photos per listing validated by MIME type, extension, and magic bytes (`cloudinary` in hosted staging or `local` in dev).
- **Search & Discovery:** Full-text keyword search, category, condition, min/max daily price filters, sorting, and pagination.
- **Smart Conflict-Free Bookings:** Half-open `[startAt, endAt)` calendar locking in `Asia/Kolkata` (stored UTC), server-calculated integer-paise price & deposit snapshots, idempotency fingerprints, and cron expiry jobs (`24h` TTL).
- **QR Handover & Virtual Deposit Ledger:** SHA-256 hashed one-time QR pickup/return tokens paired with `XXXXX-XXXXX` short manual codes, plus an append-only `DepositLedgerEntry` audit trail (`HOLD_CREATED`, `REFUND_FULL`, `REFUND_PARTIAL`, `FORFEIT_FULL`).

### CampusX Skills
- **Provider Profiles & Portfolio:** Dedicated `ServiceProviderProfile` with skills, bio, portfolio gallery, and college-scoped public visibility.
- **Structured Orders & Private Delivery:** Full lifecycle (`REQUESTED` → `ACCEPTED` → `IN_PROGRESS` → `SUBMITTED` → `REVISION_REQUESTED` → `COMPLETED`), capped revision requests, and private file downloads via expiring `120s` S3/R2 signed URLs (or local authorized stream).

### Transactions, Community & Governance
- **Razorpay TEST MODE + Mock Provider:** Unified checkout supporting `PAYMENT_PROVIDER=razorpay` (`RAZORPAY_MODE=test`) with HMAC-SHA256 verification and idempotent webhook processing (`RazorpayWebhookEvent`), alongside offline `mock` mode for local dev.
- **Real-Time Chat & Notifications:** `Socket.io` rooms (`user:<userId>`, `conversation:<conversationId>`) scoped to active transaction participants, typing indicators, read receipts, deduplicated `clientMessageId`, and persisted notifications.
- **Reviews, Disputes & Reports:** One review per party on `COMPLETED` transactions, public student reputation aggregation, multipart dispute evidence with atomic admin deposit settlement, and user/message/review moderation reports.
- **Admin Governance & MFA:** College-scoped Recharts analytics, trend insights, student/listing/service/transaction oversight, formula-escaped CSV exports, immutable `AuditLog`, `PlatformSetting` announcements/toggles, and **optional TOTP MFA** with single-use recovery codes.

---

## Product Modules

<details>
<summary><strong>Explore all 18 backend modules &amp; mapped frontend workflows</strong></summary>

| Module | Backend Namespace | Key Capabilities |
| :--- | :--- | :--- |
| **Health** | `/api/v1/health` | Liveness (`/`) and fail-closed MongoDB readiness (`/ready`) probes |
| **Auth** | `/api/v1/auth` | Registration, email OTP, login, rotating `HttpOnly` refresh cookies, forgot/reset password, Admin TOTP MFA |
| **Users** | `/api/v1/users` | Student profile updates, Student ID verification submission, safe public reputation profile |
| **Colleges** | `/api/v1/colleges` | Public active college directory & allowlisted domain lookup |
| **Rentals** | `/api/v1/rentals` | Equipment CRUD, image management, search/filters, availability windows, pricing preview |
| **Bookings** | `/api/v1/bookings` | Atomic booking creation with `Idempotency-Key`, accept/reject/cancel, status history |
| **Payments & Webhooks** | `/api/v1/payments`, `/api/v1/webhooks` | Checkout initiation, Razorpay signature verification, status reconciliation, test refunds, raw-body webhooks |
| **Deposits** | `/api/v1/deposits` | Renter/owner deposit hold views and append-only `DepositLedgerEntry` timeline |
| **Handovers** | `/api/v1/handovers` | QR & short manual code pickup/return token generation and atomic consumption |
| **Disputes** | `/api/v1/disputes` | Private evidence uploads, counterparty responses, admin settlement (`FULL` / `PARTIAL` / `NO_REFUND`) |
| **Service Profiles** | `/api/v1/service-profiles` | Provider bio, skills, portfolio gallery uploads, and public profile endpoints |
| **Services** | `/api/v1/services` | CampusX Skills listing CRUD, image validation, lifecycle status, search & filters |
| **Service Orders** | `/api/v1/service-orders` | Brief + private reference uploads, delivery submissions, capped revisions, private file downloads |
| **Chat** | `/api/v1/conversations` | Transaction-scoped conversations, message pagination, read receipts, archiving |
| **Notifications** | `/api/v1/notifications` | In-app notification inbox, unread count, mark-read, and real-time socket sync |
| **Reviews** | `/api/v1/reviews` | Completed transaction reviews, timed comment edit window, reputation stats |
| **Reports** | `/api/v1/reports` | Safety reporting for `USER`, `MESSAGE`, and `REVIEW` with duplicate-open protection |
| **Admin & Settings** | `/api/v1/admin`, `/api/v1/platform-settings` | Verifications, college-scoped analytics, user/listing moderation, CSV exports, audit logs, platform flags |

</details>

---

## User Roles and Permissions

| Capability | Verified `STUDENT` | College `ADMIN` | Platform `SUPER_ADMIN` |
| :--- | :--- | :--- | :--- |
| Browse & search college rentals/services | Own college only | Own college oversight | All colleges (filterable) |
| List equipment & offer CampusX Skills | Yes (verified required) | Moderates listings (`PAUSED`/`ARCHIVED`) | Moderates across colleges |
| Book rentals, order skills, QR handover | Yes (verified required) | Read-only transaction oversight | Read-only across colleges |
| Real-time chat & transaction reviews | Transaction participants | Moderates reported messages/reviews | Cross-college moderation |
| Approve / reject Student ID verifications | No (`403`) | Own college queue | All colleges |
| Suspend / restore student accounts | No (`403`) | `STUDENT` in own college | Across colleges |
| Resolve rental disputes & test refunds | Files / responds | Settles & refunds within own college | Settles across colleges |
| Analytics, CSV exports & `AuditLog` | No (`403`) | Own college scope | Platform-wide or filtered |
| Platform availability & maintenance flags | Reads public flags | Updates college announcement | Updates global feature/maintenance toggles |
| Optional TOTP MFA | N/A | Enrollable in `/admin/settings` | Enrollable in `/admin/settings` |

---

## Application Screenshots

CampusX uses a monochromatic black, white, and grayscale Swiss Frosted Glass design system across desktop and mobile (`320px+`).

| Desktop — Peer-to-Peer Rental Marketplace (`/rentals`) |
| :---: |
| <img src="./docs/assets/readme/rental-marketplace-desktop.png" alt="CampusX deployed desktop screenshot showing Peer-to-Peer Rental Marketplace filters, monochrome product cards, daily INR pricing, and deposit ledger indicators" width="900" /> |

<details>
<summary><strong>Screenshot Coverage &amp; Pending Captures</strong></summary>

To keep documentation strictly truthful, no fabricated mockups are included for routes not yet captured from the updated live build:
- **Included:** Deployed Desktop Rental Marketplace (`./docs/assets/readme/rental-marketplace-desktop.png`).
- **Pending Future Captures:** Updated post-refinement mobile screenshots (`320px`–`430px`), Landing Page (`/`), Student Workspace Dashboard (`/dashboard`), QR Pickup/Return Handover (`/dashboard/bookings/:id/handover`), CampusX Skills (`/services`), Real-Time Chat (`/dashboard/messages`), and Admin Analytics/MFA Settings (`/admin/analytics`, `/admin/settings`).

</details>

---

## Application Architecture

<div align="center">
  <img src="./docs/assets/readme/campusx-architecture-overview.svg" alt="CampusX modular monolith architecture connecting React Vite SPA, Express REST and Socket.io server, MongoDB Atlas, Cloudinary, S3 or R2 private storage, and Razorpay Test Mode" width="100%" />
</div>

CampusX is engineered as a **modular monolith** (`client/` SPA + `server/` Express API + Socket.io realtime engine):

```mermaid
flowchart LR
  subgraph Client["Client SPA (React 18 + Vite 6)"]
    UI["Monochrome Glassmorphism UI"]
    RQ["TanStack Query + Axios"]
    SC["Socket.io Client"]
  end

  subgraph Server["Express.js Modular Monolith (Node 22.24)"]
    SEC["Security Edge: Helmet CSP, CORS, CSRF Origin, Rate Limit, NoSQL Sanitize"]
    MOD["18 Domain Modules (/api/v1/*)"]
    WH["Raw-Body Webhook Route (/api/v1/webhooks/razorpay)"]
    IO["Socket.io Auth & Room Gateway"]
    CRON["node-cron Expiry Jobs"]
  end

  subgraph External["Data & External Services"]
    DB[("MongoDB Atlas (Replica Set)")]
    RZP["Razorpay Gateway (TEST MODE)"]
    CLD["Cloudinary (Public Media)"]
    S3["AWS S3 / Cloudflare R2 (Private Deliverables)"]
    SMTP["Nodemailer SMTP (OTP / Reset)"]
  end

  UI --> RQ
  UI --> SC
  RQ -->|"HTTPS + HttpOnly Cookie + JWT"| SEC
  SC -->|"WSS + JWT Handshake"| IO
  SEC --> MOD
  MOD --> DB
  WH --> RZP
  WH --> DB
  MOD --> RZP
  MOD --> CLD
  MOD --> S3
  MOD --> SMTP
  IO --> DB
  CRON --> DB
```

---

## Technology Stack

<div align="center">
  <img src="./docs/assets/readme/campusx-tech-stack.svg" alt="CampusX verified technology stack across Frontend, Backend, Storage and Payments, and QA/CI toolchain" width="100%" />
</div>

<details>
<summary><strong>Exact Verified Runtime &amp; Development Dependencies (from package.json)</strong></summary>

| Layer | Runtime Dependencies | Development &amp; QA Dependencies |
| :--- | :--- | :--- |
| **Root / Engines** | Node.js `>=22.12.0 <23` (`.nvmrc` pinned to `22.24.0`), npm `>=10.0.0` | `concurrently ^9.1.2` |
| **Frontend (`client/`)** | `react ^18.3.1`, `react-dom ^18.3.1`, `react-router-dom ^7.1.5`, `axios ^1.7.9`, `@tanstack/react-query ^5.66.0`, `react-hook-form ^7.93.0`, `@hookform/resolvers ^7.0.14`, `zod ^4.6.7`, `socket.io-client ^4.8.4`, `recharts ^3.11.3`, `gsap ^3.15.1`, `qrcode.react ^4.2.0`, `html5-qrcode ^2.3.8`, `lucide-react ^0.475.0`, `@hugeicons/react ^1.1.11`, `react-hot-toast ^2.5.1` | `vite ^6.1.0`, `tailwindcss ^3.4.17`, `autoprefixer ^10.4.20`, `postcss ^8.5.1`, `vitest ^5.1.2`, `@testing-library/react ^16.2.0`, `@testing-library/jest-dom ^6.6.3`, `jsdom ^26.0.0`, `eslint ^9.19.0` |
| **Backend (`server/`)** | `express ^4.21.2`, `mongoose ^9.13.4` (`mongodb` driver `7.9.1`), `zod ^4.6.7`, `jsonwebtoken ^9.0.3`, `bcryptjs ^3.0.3`, `cookie-parser ^1.4.7`, `cors ^2.8.5`, `helmet ^8.0.0`, `express-rate-limit ^7.5.0`, `socket.io ^4.8.4`, `multer ^2.5.0`, `node-cron ^4.6.0`, `nodemailer ^10.6.3`, `razorpay ^2.9.8`, `cloudinary ^2.11.0`, `@aws-sdk/client-s3 ^3.1189.0`, `@aws-sdk/s3-request-presigner ^3.1189.0`, `date-fns ^4.4.0`, `date-fns-tz ^3.2.0` | `vitest ^5.1.2`, `supertest ^7.0.0`, `mongodb-memory-server ^12.0.0`, `socket.io-client ^4.8.4`, `nodemon ^3.1.9`, `eslint ^9.19.0` |

</details>

---

## Authentication and Security

CampusX implements defense-in-depth application security controls verified across `securityHardening.test.js` and `auth.test.js` *(application-level controls; not a third-party penetration-testing certification)*:

- **JWT Access + Rotating Refresh Cookies:** Short-lived bearer JWT access tokens in memory paired with `HttpOnly` refresh cookies (`RefreshSession`), automatic token family revocation upon reuse detection, and `Cache-Control: no-store` on auth/financial routes.
- **Cross-Origin CSRF Protection:** Exact-origin credentialed CORS (`CLIENT_URL` / `ALLOWED_ORIGINS` without wildcards in staging/production) plus `Origin`/`Referer` validation on cookie-authenticated refresh and logout routes.
- **Password, OTP & MFA Hardening:** `bcryptjs` password hashing, peppered SHA-256 OTP and password-reset tokens (`EmailOTP`, `PasswordResetToken`), suspended-user enforcement across login/reset/Socket.io, and **optional Admin TOTP MFA** (`MFA_ENCRYPTION_KEY`) with single-use recovery codes.
- **Input, Header & NoSQL Protection:** `Helmet` strict CSP (`checkout.razorpay.com`, `res.cloudinary.com`), recursive sanitization stripping `$`, `.`, and `__proto__` keys, strict Zod 4 schema validation, and tiered `express-rate-limit` with `Retry-After` headers and `trust proxy` configuration.
- **College Isolation & IDOR Prevention:** Server-side `collegeId` derivation from `req.user` (`adminScope.js` / `requireVerifiedStudent`), blocking cross-college reads/writes and preventing privilege escalation.
- **File Upload & Private Storage Security:** Extension, MIME, and magic-byte header validation, path-traversal guards, fail-closed `501 PRIVATE_FILE_STORE_REQUIRED` if `APP_ENV=production` lacks S3/R2, and expiring `120s` signed download URLs.
- **Financial & Audit Integrity:** Raw-body HMAC-SHA256 Razorpay webhook signature check, webhook event deduplication (`RazorpayWebhookEvent`), `Idempotency-Key` enforcement on bookings/orders/refunds, integer-paise math, immutable `AuditLog` & `DepositLedgerEntry` hooks, and secret-redacted JSON logging.

See [Security Audit](./docs/SECURITY_AUDIT.md), [Security Checklist](./docs/SECURITY_CHECKLIST.md), and [Deployment Security](./docs/DEPLOYMENT_SECURITY.md) for full details.

---

## How the Platform Works

<div align="center">
  <img src="./docs/assets/readme/campusx-workflows-strip.svg" alt="CampusX end-to-end workflows for Student Verification, Peer Rental QR Handover, and CampusX Skills Orders" width="100%" />
</div>

### 1. Student Verification Journey

```mermaid
flowchart LR
  A["Register with College Email"] --> B["Domain Matched to Active College"]
  B --> C["Verify 6-Digit Email OTP"]
  C --> D["Submit Student ID, Dept & Year"]
  D --> E{"College Admin Review"}
  E -->|"Approve"| F["VERIFIED Student Access"]
  E -->|"Reject with Reason"| G["REJECTED (Resubmittable)"]
```

### 2. Peer-to-Peer Rental Lifecycle

```mermaid
flowchart LR
  R1["Browse / Check [startAt, endAt)"] --> R2["Request Booking (Idempotent ACID Tx)"]
  R2 --> R3{"Owner Decision / 24h Expiry"}
  R3 -->|"Reject / Expire"| R4["Released Dates"]
  R3 -->|"Accept"| R5["Checkout (Mock or Razorpay TEST MODE)"]
  R5 --> R6["Pickup QR / Manual Code Consumed"]
  R6 --> R7{"Return Exchange"}
  R7 -->|"Normal Return QR"| R8["Completed + Virtual Deposit Refunded"]
  R7 -->|"Issue Reported"| R9["Dispute + Private Evidence -> Admin Settlement"]
  R8 --> R10["Mutual Reviews"]
```

### 3. CampusX Skills Service Order Lifecycle

```mermaid
flowchart LR
  S1["Create Service Listing + Portfolio"] --> S2["Buyer Submits Brief + Ref Files"]
  S2 --> S3{"Provider Decision"}
  S3 -->|"Accept"| S4["Checkout (Mock or Razorpay TEST MODE)"]
  S4 --> S5["In Progress -> Upload Private Deliverable"]
  S5 --> S6{"Buyer Review"}
  S6 -->|"Revisions Remaining"| S7["Revision Requested -> Redelivery"]
  S7 --> S6
  S6 -->|"Approve"| S8["COMPLETED + Mutual Reviews"]
```

---

## Database Design

CampusX uses MongoDB Atlas with Mongoose 9 (`24` document models) and replica-set ACID multi-document transactions for bookings, payments, deposit ledger entries, handovers, and dispute resolutions.

```mermaid
erDiagram
  College ||--o{ User : "scopes"
  User ||--o{ RentalItem : "owns"
  User ||--o| ServiceProviderProfile : "has"
  User ||--o{ Service : "offers"
  RentalItem ||--o{ Booking : "reserved by"
  Booking ||--o{ Payment : "paid via"
  Booking ||--o| DepositHold : "holds"
  DepositHold ||--o{ DepositLedgerEntry : "records"
  Booking ||--o{ HandoverToken : "verified by"
  Booking ||--o| Dispute : "escalates to"
  Service ||--o{ ServiceOrder : "ordered as"
  ServiceOrder ||--o{ Payment : "paid via"
  Booking ||--o{ Conversation : "anchors"
  ServiceOrder ||--o{ Conversation : "anchors"
  Conversation ||--o{ Message : "contains"
  User ||--o{ Review : "receives"
  User ||--o{ Notification : "receives"
  College ||--o{ AuditLog : "audits"
```

<details>
<summary><strong>Complete Inventory of 24 Mongoose Models</strong></summary>

| Domain Group | Models &amp; Purpose |
| :--- | :--- |
| **Identity &amp; Access** | `User` (roles, verification status, optional MFA secrets, suspension state), `College` (allowlisted email domains, timezone, active status), `EmailOTP` (hashed 6-digit OTPs), `PasswordResetToken` (hashed reset tokens), `RefreshSession` (rotating token family tracking) |
| **Rental Marketplace** | `RentalItem` (owner, college scope, category, condition, daily/weekly pricing &amp; deposit in integer paise, status lifecycle), `Booking` (renter, owner, half-open `[startAt, endAt)`, price snapshot, status &amp; history), `HandoverToken` (hashed QR + short manual pickup/return tokens), `Dispute` (claim, private evidence files, atomic settlement metadata) |
| **Payments &amp; Ledger** | `Payment` (booking/order reference, provider `mock`/`razorpay`, order/payment IDs, idempotency), `DepositHold` (virtual security deposit balance &amp; status), `DepositLedgerEntry` (append-only hold/refund/forfeit journal), `Refund` (Razorpay test-mode full/partial refund records), `RazorpayWebhookEvent` (replay/deduplication store) |
| **CampusX Skills** | `ServiceProviderProfile` (skills, bio, portfolio media), `Service` (micro-service catalog item, pricing, delivery days, max revisions), `ServiceOrder` (buyer, provider, private reference/deliverable keys, revision tracking) |
| **Community &amp; Governance** | `Conversation`, `Message`, `Notification`, `Review`, `Report`, `AuditLog` (immutable administrative/security event log), `PlatformSetting` (per-college announcements &amp; global feature toggles), `SchemaMigration` (forward-only migration ledger) |

</details>

---

## API Structure

All REST endpoints are prefixed with `/api/v1` and return standardized `{ success, message, data, meta }` / `{ success: false, message, code, errors }` JSON envelopes (see [API Conventions](./docs/API_CONVENTIONS.md)).

| Namespace | Prefix | Highlights |
| :--- | :--- | :--- |
| **Health** | `/api/v1/health` | `GET /` (liveness + env mode metadata, no secrets), `GET /ready` (`200` connected / `503` if MongoDB disconnected) |
| **Auth &amp; Sessions** | `/api/v1/auth` | `/register`, `/verify-email`, `/resend-verification`, `/login`, `/refresh`, `/logout`, `/me`, `/forgot-password`, `/reset-password`, MFA challenge |
| **Users &amp; Colleges** | `/api/v1/users`, `/api/v1/colleges` | Profile management, ID verification submission, eligibility check, public college domains, safe student public profiles |
| **Rentals &amp; Bookings** | `/api/v1/rentals`, `/api/v1/bookings` | Listing CRUD, images, availability checks, atomic idempotent bookings (`Idempotency-Key`), accept/reject/cancel |
| **Payments &amp; Webhooks** | `/api/v1/payments`, `/api/v1/webhooks` | Checkout orders, `/razorpay/verify`, status reconciliation, test refunds, raw-body `POST /razorpay` webhook |
| **Deposits, Handovers &amp; Disputes** | `/api/v1/deposits`, `/api/v1/handovers`, `/api/v1/disputes` | Virtual deposit ledger, pickup/return QR &amp; short code verification, private dispute evidence &amp; resolution |
| **CampusX Skills** | `/api/v1/service-profiles`, `/api/v1/services`, `/api/v1/service-orders` | Provider portfolio, service CRUD, orders, private S3/R2 deliverable uploads/downloads (`120s` signed URLs), revisions |
| **Chat, Notifications &amp; Trust** | `/api/v1/conversations`, `/api/v1/notifications`, `/api/v1/reviews`, `/api/v1/reports` | REST + Socket.io (`user:*`, `conversation:*`), unread counts, verified transaction reviews, abuse reporting |
| **Admin &amp; Settings** | `/api/v1/admin`, `/api/v1/platform-settings` | Student approvals, college-scoped analytics (`7d`/`30d`/`90d`/`academic_year`/`custom`), moderation, CSV exports, audit logs, TOTP MFA settings |

---

## Project Structure

```text
CampusX/
├── .github/workflows/ci.yml      # GitHub Actions CI (Node 22.24.0, lint, server/client tests, build, audits)
├── .nvmrc                        # Target Node.js runtime pin (22.24.0)
├── render.yaml                   # Render staging API deployment manifest
├── package.json                  # Root orchestration scripts & Node/npm engine constraints
├── client/                       # React + Vite SPA workspace
│   ├── vercel.json               # SPA rewrites & security headers
│   ├── vite.config.js            # Vite build & Vitest jsdom test config
│   ├── .env.example              # Frontend VITE_* template
│   └── src/
│       ├── app/                  # Router & route protection guards
│       ├── components/           # Shared monochrome UI primitives & React Bits components
│       ├── context/              # AuthContext & SocketContext
│       ├── features/             # Domain API clients, Zod schemas, React Query hooks & widgets
│       ├── layouts/              # PublicLayout, DashboardLayout & AdminLayout
│       ├── pages/                # Route-level pages
│       └── __tests__/            # Vitest + React Testing Library suites
├── server/                       # Express API & Socket.io server workspace
│   ├── vitest.config.js          # Vitest Node replica-set test config
│   ├── .env.example              # Backend environment template (placeholders only)
│   ├── src/
│   │   ├── config/               # Zod env validation, MongoDB Atlas connection, cookie helpers
│   │   ├── jobs/                 # Automated booking & service-order expiry cron jobs
│   │   ├── middleware/           # Auth, RBAC, college scope, CSRF Origin, rate limit, sanitization, uploads
│   │   ├── migrations/           # Forward-only migrations (SchemaMigration)
│   │   ├── models/               # 24 Mongoose schemas & ledger/audit hooks
│   │   ├── modules/              # 18 modular domain route/controller/service units
│   │   ├── realtime/             # Socket.io JWT handshake & transaction chat rooms
│   │   ├── scripts/              # seedDemo, db:init-indexes, db:migrate, repair:admin-college-scope
│   │   ├── services/             # Mail & storage providers (local, Cloudinary, private S3/R2)
│   │   └── utils/                # Structured secret-redacting logger, TOTP MFA, ACID transaction helper
│   └── tests/                    # 16 Supertest + MongoMemoryReplSet integration suites
└── docs/                         # Architecture, security, API, testing & asset documentation
    └── assets/readme/            # Custom monochrome README SVGs & verified screenshots
```

---

## Local Installation

### Prerequisites

- **Git**
- **Node.js `22.24.0`** (repository `engines`: `>=22.12.0 <23`; matches `.nvmrc`, `render.yaml`, and CI)
- **npm `>=10.0.0`**
- **MongoDB Atlas** cluster (or a replica-set MongoDB instance — required for multi-document ACID booking/payment transactions)

### Step 1 — Clone the Repository

```bash
git clone https://github.com/itShubhamPrajapati/CampusX.git
cd CampusX
```

### Step 2 — Install Dependencies

```bash
npm run install:all
```

This installs root tooling (`concurrently`), `client/`, and `server/` dependencies cleanly.

### Step 3 — Copy Environment Templates

```bash
# PowerShell / Unix equivalent: copy templates into local untracked .env files
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Fill `server/.env` and `client/.env` locally (never commit `.env` files or secrets). See [Environment Configuration](#environment-configuration) below.

### Step 4 — Optional: Sync Indexes & Seed Initial College/Admin

```bash
npm --prefix server run db:init-indexes
npm run seed:demo
```

---

## Environment Configuration

> [!CAUTION]
> **Security Rule:** All `VITE_*` variables are bundled into client-side JavaScript in `client/dist/` and are publicly visible in the browser. Never place API secrets, webhook secrets, database URIs, or keys inside `client/.env`.

<details>
<summary><strong>Complete Environment Variable Reference (Names &amp; Purposes Only — No Secrets)</strong></summary>

#### Backend (`server/.env`)

| Group | Variable Name | Req / Opt | Safe Placeholder / Purpose | Env Scope |
| :--- | :--- | :--- | :--- | :--- |
| **App** | `PORT`, `NODE_ENV`, `APP_ENV`, `LOG_LEVEL` | Required | `5000`, `development` / `production`, `development` / `staging`, `info` | All |
| **Database** | `MONGODB_URI` | Required (staging/prod) | `mongodb+srv://...` Atlas replica-set URI | All |
| **Auth &amp; Cookies** | `CLIENT_URL`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `MFA_ENCRYPTION_KEY` | Required (`JWT` 32+ chars) | Exact origin (`http://localhost:5173`), strong random secrets, `COOKIE_SECURE=true` + `none` for cross-site HTTPS | All |
| **OTP &amp; Mail** | `OTP_PEPPER`, `OTP_TTL_MINUTES`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_ATTEMPTS`, `PASSWORD_RESET_TTL_MINUTES`, `MAIL_MODE`, `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Required (`OTP_PEPPER` 16+ chars; SMTP if `MAIL_MODE=smtp`) | `console` for local dev logs, `smtp` for hosted mail delivery | All |
| **College Seed** | `DEMO_COLLEGE_NAME`, `DEMO_COLLEGE_EMAIL_DOMAINS`, `ALLOW_MANUAL_COLLEGE_VERIFICATION`, `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Optional (for `seed:demo`) | Target college domain allowlist &amp; initial college admin seed | Setup / Dev |
| **Image Storage** | `IMAGE_STORAGE_PROVIDER`, `MAX_IMAGE_SIZE_MB`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Required (`cloudinary` in prod) | `local` for dev, `cloudinary` for hosted image uploads | All |
| **Private Storage** | `PRIVATE_STORAGE_PROVIDER`, `PRIVATE_S3_BUCKET`, `PRIVATE_S3_REGION`, `PRIVATE_S3_ENDPOINT`, `PRIVATE_S3_ACCESS_KEY_ID`, `PRIVATE_S3_SECRET_ACCESS_KEY`, `PRIVATE_S3_FORCE_PATH_STYLE`, `PRIVATE_SIGNED_URL_TTL_SECONDS` | Required (`s3` in prod) | `local` in dev; `s3` (AWS S3 / Cloudflare R2) for dispute evidence &amp; service deliverables (`120`s signed URLs) | All |
| **Razorpay Test** | `PAYMENT_PROVIDER`, `MOCK_PAYMENTS_ENABLED`, `ALLOW_MOCK_PAYMENTS_IN_STAGING`, `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_CURRENCY` | Required when `PAYMENT_PROVIDER=razorpay` | `mock` (dev) or `razorpay` with `RAZORPAY_MODE=test` (`rzp_test_*` keys); `RAZORPAY_WEBHOOK_SECRET` is separate from API key secret | Dev / Staging |
| **Marketplace Rules** | `BOOKING_REQUEST_TTL_HOURS`, `ACCEPTED_BOOKING_TTL_HOURS`, `DEFAULT_CAMPUS_TIMEZONE`, `QR_HANDOVER_TTL_MINUTES`, `MANUAL_HANDOVER_TTL_MINUTES`, `MAX_DISPUTE_EVIDENCE_IMAGES`, `MAX_DISPUTE_EVIDENCE_IMAGE_SIZE_MB` | Optional | Defaults (`24`, `24`, `Asia/Kolkata`, `10`, `5`, `3`, `5`) | All |
| **Skills &amp; Chat** | `SERVICE_ORDER_REQUEST_TTL_HOURS`, `SERVICE_ORDER_PAYMENT_TTL_HOURS`, `SERVICE_MAX_PRICE_PAISE`, `MAX_SERVICE_ORDER_FILES`, `MAX_SERVICE_ORDER_FILE_SIZE_MB`, `SOCKET_MESSAGE_RATE_LIMIT_PER_MIN`, `REVIEW_EDIT_WINDOW_MINUTES` | Optional | Defaults (`24`, `24`, `5000000`, `5`, `20`, `30`, `15`) | All |

#### Frontend (`client/.env`)

| Variable Name | Req / Opt | Example Placeholder | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Required | `http://localhost:5000/api/v1` | Public backend API base URL |
| `VITE_SOCKET_URL` | Optional | `http://localhost:5000` | Optional explicit Socket.io origin override |

</details>

---

## Running the Project

```bash
# Run Express API (port 5000) + React Vite dev server (port 5173) concurrently
npm run dev

# Or run separately:
npm run dev:server
npm run dev:client
```

### Local Endpoints &amp; Health Checks

- **Frontend App:** `http://localhost:5173`
- **Backend API Base:** `http://localhost:5000/api/v1`
- **API Liveness Check:** `GET http://localhost:5000/api/v1/health` → `200 OK` (returns app env &amp; payment mode flags, zero secrets)
- **Database Readiness Check:** `GET http://localhost:5000/api/v1/health/ready` → `200 OK` when MongoDB Atlas is connected, `503` if disconnected
- **Read-Only Migration Dry-Run:** `npm --prefix server run db:migrate -- --dry-run`
- **Admin Scope Diagnostic/Repair:** `npm run repair:admin-college-scope`

---

## Testing

```bash
# Backend integration & unit tests (Vitest + Supertest + MongoMemoryReplSet)
npm --prefix server run test

# Frontend component & integration tests (Vitest + React Testing Library + jsdom)
npm --prefix client run test

# ESLint across client and server
npm run lint

# Production Vite bundle build (client/dist)
npm run build

# Production & full dependency vulnerability audits
npm --prefix server audit --omit=dev
npm --prefix client audit --omit=dev
npm --prefix server audit
npm --prefix client audit
```

### Verified Automated Test Baseline

| Check | Environment / Scope | Verified Result |
| :--- | :--- | :--- |
| **Server Test Suite (`npm --prefix server run test`)** | Automated (`Vitest 5.1.2`, `Supertest 7`, `mongodb-memory-server 12.0.0` replica set; mocked Razorpay/S3 clients) | **16 files / 73 tests passing** |
| **Client Test Suite (`npm --prefix client run test`)** | Automated (`Vitest 5.1.2`, `React Testing Library 16.2`, `jsdom 26`; mocked API responses) | **13 files / 62 tests passing** |
| **ESLint (`npm run lint`)** | Static analysis (`client/` &amp; `server/`) | **PASS (`0` errors)** |
| **Vite Production Build (`npm run build`)** | Production SPA bundle (`client/dist`) | **PASS (`8770` modules)** |
| **GitHub Actions CI (`.github/workflows/ci.yml`)** | Automated pipeline (`Node 22.24.0`: lint, server tests, client tests, build, prod &amp; full `npm audit`) | Configured on `push` &amp; `pull_request` |

> [!NOTE]
> Automated tests run locally against `mongodb-memory-server` with mocked external providers (Razorpay SDK, S3/R2, SMTP). Live hosted provider verification requires configured staging credentials and manual sign-off per [Production Release Gate](./docs/PRODUCTION_RELEASE_GATE.md).

---

## Deployment

CampusX is deployed as an **academic / staging demonstration** across free cloud tiers:

- **Public Frontend:** `https://campusx-frontend-pfvi.onrender.com/` (also supports Vercel static hosting via `client/vercel.json`)
- **Backend API:** `https://campusx-api-bb74.onrender.com/` (configured via root `render.yaml`, Node `22.24.0`, `APP_ENV=staging`, `NODE_ENV=production`, `healthCheckPath: /api/v1/health/ready`)
- **Database:** MongoDB Atlas (replica-set cluster)
- **Cross-Site Auth Cookies:** `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, `trust proxy` enabled, exact `CLIENT_URL` CORS origin
- **External Media &amp; Test Gateway:** Cloudinary (`public` equipment/service photos), AWS S3 / Cloudflare R2 (`private` dispute &amp; deliverable files), and Razorpay `TEST MODE` (`https://<backend>/api/v1/webhooks/razorpay`).

---

## Current Limitations

- **Free-Tier Cold Starts &amp; Resource Limits:** Hosted on free cloud tiers (Render Free services sleep after inactivity, resulting in cold-start latency on initial requests).
- **Single-Instance Process Stores:** Rate-limiting (`express-rate-limit`) and `Socket.io` socket maps run in single-instance memory (Redis backplane deferred).
- **Test-Only Payments:** Real-money checkout, payouts, and bank escrow are disabled (`RAZORPAY_MODE=test` / mock fallback only).
- **External Provider Setup Dependencies:** Hosted SMTP email delivery, private S3/R2 object storage buckets, live HTTPS Razorpay webhook verification, and scheduled MongoDB Atlas restore drills depend on operator-configured staging credentials (see [Production Release Gate](./docs/PRODUCTION_RELEASE_GATE.md)).
- **No Automated Antivirus Worker:** Uploaded files pass extension, MIME, size, and magic-byte validation, while external ClamAV/AV malware scanning is deferred.

---

## Roadmap

### Completed
- Core MERN modular-monolith foundation, health/readiness endpoints, structured redacted logging, and Zod env validation
- Institutional email domain allowlisting, 6-digit OTP verification, rotating refresh cookies, and Student ID approval workflow
- Peer-to-peer rental marketplace, half-open `[startAt, endAt)` ACID booking engine, and automated expiry cron jobs
- Simulated mock checkout + Razorpay `TEST MODE` checkout, HMAC verification, idempotent webhooks, and test refunds
- QR + unambiguous manual code (`XXXXX-XXXXX`) handovers, append-only virtual deposit ledger, and atomic dispute resolution
- CampusX Skills micro-service marketplace, portfolios, structured orders, capped revisions, and private S3/R2 signed downloads
- Real-time `Socket.io` chat, persisted notifications, transaction reviews, public reputation, and moderation reports
- College-scoped Admin Recharts analytics, CSV exports, immutable `AuditLog`, `PlatformSetting`, and optional Admin TOTP MFA
- Monochromatic black/white/grayscale glassmorphism UI with React Bits interactive primitives (`ShinyText`, `GradualBlur`, `GlassIcons`, `StarBorder`, `Stepper`, `AnimatedContent`, `PillNav`, `PeekRating`)

### In Progress (External Staging Sign-Off)
- End-to-end live hosted verification of private S3/R2 buckets, SMTP mail delivery, Razorpay Test Mode webhooks, and isolated Atlas snapshot restore drills

### Planned
- Automated backup restore testing &amp; observability dashboards
- Redis rate-limit &amp; Socket.io adapter for horizontal scaling
- Malware/AV upload scanning pipeline &amp; institutional SSO exploration

---

## Contributing

1. **Fork &amp; Branch:** Fork the repository and create a descriptive feature branch from `main` (e.g., `git checkout -b fix/booking-date-edge-case`).
2. **Follow Privacy &amp; Security Rules:** Never commit `.env` files, credentials, real student data, or `RAZORPAY_MODE=live` changes.
3. **Run Quality Checks Before Opening a PR:**
   ```bash
   npm run lint
   npm --prefix server run test
   npm --prefix client run test
   npm run build
   ```
4. **Open a Pull Request:** Describe the problem, module scope, and test output clearly.

---

## Academic Project Context

CampusX was developed as a **BSc Computer Science academic demonstration project** to showcase end-to-end full-stack engineering across database transactions, multi-tenant college isolation, payment gateway integration in Test Mode, real-time WebSockets, security hardening, automated testing (`Vitest` + `Supertest` + `MongoMemoryReplSet`), and cloud staging deployment. It is designed for evaluation and live faculty demonstration rather than commercial production operations.

---

## Documentation Index

- **Architecture &amp; Standards:** [Architecture](./docs/ARCHITECTURE.md) • [API Conventions](./docs/API_CONVENTIONS.md) • [Database Plan](./docs/DATABASE_PLAN.md) • [Project Rules](./docs/PROJECT_RULES.md) • [Implementation Log](./docs/IMPLEMENTATION_LOG.md)
- **Domain Guides:** [Authentication](./docs/AUTHENTICATION_GUIDE.md) • [Rental Marketplace](./docs/RENTAL_MARKETPLACE_GUIDE.md) • [Booking Engine](./docs/BOOKING_ENGINE_GUIDE.md) • [QR Handover](./docs/QR_HANDOVER_GUIDE.md) • [Deposit Ledger](./docs/DEPOSIT_LEDGER_GUIDE.md) • [Dispute Management](./docs/DISPUTE_MANAGEMENT_GUIDE.md) • [Service Marketplace](./docs/SERVICE_MARKETPLACE_GUIDE.md) • [Service Orders](./docs/SERVICE_ORDER_GUIDE.md) • [Razorpay Test Mode](./docs/RAZORPAY_TEST_MODE_GUIDE.md)
- **Security &amp; Release Gate:** [Security Audit](./docs/SECURITY_AUDIT.md) • [Security Checklist](./docs/SECURITY_CHECKLIST.md) • [Deployment Security](./docs/DEPLOYMENT_SECURITY.md) • [Secret Rotation Runbook](./docs/SECRET_ROTATION_RUNBOOK.md) • [Backup &amp; Recovery](./docs/DATABASE_BACKUP_AND_RECOVERY.md) • [Staging Deployment Guide](./docs/STAGING_DEPLOYMENT_GUIDE.md) • [Production Release Gate](./docs/PRODUCTION_RELEASE_GATE.md)

---

## License

This repository does not currently include a standalone `LICENSE` file in the root directory. All source code and documentation are shared for BSc Computer Science academic demonstration and evaluation.
