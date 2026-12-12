# CampusX — *Rent. Share. Earn. Connect.*

> **College-Exclusive Peer-to-Peer Rental & Student Micro-Service Marketplace**  
> Built on a modular-monolith MERN stack (**MongoDB Atlas + Express.js + React + Vite + Node.js**) with strict college-level isolation, concurrency-safe bookings, QR-verified handovers, real-time Socket.io chat, optional Admin TOTP MFA, and **Razorpay Test Mode** checkout.

> [!IMPORTANT]
> **Academic & Staging Payment Disclaimer:** CampusX supports **Simulated Mock Payments** and **Razorpay TEST MODE ONLY** (`RAZORPAY_MODE=test`). Live money processing, real student payouts, and escrow transfers are intentionally disabled in code and environment validation.

---

## Core Capabilities

### Student & Campus Trust Layer
- **College Domain Allowlist & Verification:** Institutional email domain matching (`College`), 6-digit hashed email OTP verification, plus manual Student ID verification workflow (`NOT_SUBMITTED` -> `PENDING_VERIFICATION` -> `VERIFIED` / `REJECTED`) with admin approval.
- **Unified Verified Account:** One verified `STUDENT` account can rent items, list equipment, purchase micro-services, and offer skills inside its verified campus.
- **Role & Scope Separation:** Strict separation across `STUDENT`, college-scoped `ADMIN`, and platform-wide `SUPER_ADMIN`.

### Peer-to-Peer Rental Marketplace & Smart Booking Engine
- **Rental Catalog:** Multi-image uploads (`local` / `cloudinary` with magic-byte validation), category/condition/price filters, search, sorting, pagination, and lifecycle controls (`DRAFT` -> `ACTIVE` -> `PAUSED` -> `ARCHIVED`).
- **Concurrency-Safe Reservations:** Half-open `[startAt, endAt)` date intervals in `Asia/Kolkata` (persisted UTC), server-side daily/weekly integer-paise price snapshots, MongoDB replica-set ACID transactions preventing overlapping confirmed bookings, idempotency fingerprints, and automated expiry jobs.
- **QR Handover & Virtual Deposit Ledger:** One-time hashed QR pickup and return tokens, append-only `DepositLedgerEntry`, private dispute evidence uploads, and atomic admin dispute resolution (`FULL_REFUND` / `PARTIAL_REFUND` / `NO_REFUND`).

### CampusX Skills (Micro-Service Marketplace)
- **Provider Profiles & Portfolio:** Skill listings with showcase images, fixed integer-paise pricing, delivery windows, and capped revision counts.
- **Order & Private Delivery Pipeline:** `REQUESTED` -> `ACCEPTED` -> `IN_PROGRESS` -> `SUBMITTED` -> `REVISION_REQUESTED` -> `COMPLETED`, with private deliverables stored via **S3 / Cloudflare R2** (with expiring signed download URLs in staging/production) or local private storage in development.

### Real-Time Engagement, Reputation & Admin Governance
- **Real-Time Transaction Chat & Notifications:** Authenticated `Socket.io` rooms scoped strictly to active booking/order participants with rate limiting and persistent message history.
- **Reviews & Moderation:** Transaction-verified ratings, public student reputation profiles, abuse reporting, immutable `AuditLog` tracking, Recharts analytics dashboards, CSV exports, and **optional Admin TOTP MFA** with single-use recovery codes.
- **Swiss Monochrome Glassmorphism UI:** Strictly monochromatic black, white, and grayscale responsive interface across mobile (`320px+`), tablet, and desktop.

---

## Technology Stack & Verified Versions

| Layer | Technologies |
| --- | --- |
| **Runtime** | Node.js `22.24.0` (`>=22.12.0 <23`), npm `>=10.0.0` (ES Modules across client & server) |
| **Frontend** | React `18.3`, Vite `6.4.6`, Tailwind CSS `3.4`, React Router `7`, Axios, TanStack Query `5`, React Hook Form `7.93.0`, `@hookform/resolvers` `7.0.14`, Zod `4.6.7`, Socket.io Client `4.8.4`, Recharts `3`, QRCode / `html5-qrcode`, Hugeicons / Lucide |
| **Backend** | Express `4.21`, Mongoose `9.13.4` (`mongodb` driver `7.9.1`), Zod `4.6.7`, JWT + `bcrypt`, Helmet, CORS, `express-rate-limit`, `multer`, `node-cron`, Nodemailer, Razorpay SDK (`test` mode), Cloudinary, `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, `socket.io` `4.8.4` |
| **Testing & Quality** | Vitest `5.1.2`, Supertest `7`, React Testing Library `16`, `jsdom` `26`, `mongodb-memory-server` `12.0.0`, ESLint `9` |

---

## Project Structure

```text
CampusX/
├── .github/workflows/ci.yml      # GitHub Actions CI (Node 22.24.0, lint, tests, build, audits)
├── .nvmrc                        # Target Node.js patch pin (22.24.0)
├── render.yaml                   # Render staging backend deployment blueprint
├── package.json                  # Root monorepo scripts & bounded engine range
├── client/
│   ├── vercel.json               # Vercel security headers & SPA rewrites
│   ├── vite.config.js            # Vite build & Vitest jsdom config
│   ├── .env.example              # Frontend Vite environment placeholders
│   └── src/
│       ├── app/                  # Router & route guards
│       ├── components/           # Shared UI primitives & React Bits components
│       ├── context/              # Auth & Socket contexts
│       ├── features/             # Domain APIs, schemas, hooks & components
│       ├── layouts/              # Public, Dashboard & Admin responsive shells
│       └── pages/                # Route pages
├── server/
│   ├── vitest.config.js          # Vitest Node replica-set test config
│   ├── .env.example              # Backend environment template (placeholders only)
│   └── src/
│       ├── config/               # Zod env validation, MongoDB pool/timeouts, auth cookies
│       ├── jobs/                 # Background booking & service-order expiry jobs
│       ├── middleware/           # Auth, RBAC, CSRF Origin guard, NoSQL sanitizer, rate limiters, uploads
│       ├── migrations/           # Forward-only versioned migrations (SchemaMigration ledger)
│       ├── models/               # Mongoose schemas & append-only audit/ledger hooks
│       ├── modules/              # Domain modules (auth, users, colleges, rentals, bookings, payments, handovers, disputes, services, serviceOrders, chat, notifications, reviews, reports, admin, health)
│       ├── realtime/             # Socket.io JWT auth & room messaging
│       ├── scripts/              # seedDemo, db:init-indexes, db:migrate, repair:admin-college-scope
│       ├── services/             # Mail & storage providers (local, Cloudinary, private S3/R2)
│       └── utils/                # Logger with redaction, TOTP MFA helpers, transactions, crypto
└── docs/                         # Architecture, API, testing, security & staging release-gate docs
```

---

## Local Quick Start

### 1. Prerequisites
- **Node.js:** `22.24.0` (recommended; matches `.nvmrc`, `render.yaml`, and CI)
- **MongoDB:** MongoDB Atlas replica-set cluster (required for multi-document ACID transactions)

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Configure Environment Variables
Copy the example templates without committing `.env` files:
- `server/.env.example` -> `server/.env`
- `client/.env.example` -> `client/.env`

Key variables inside `server/.env`:
- `MONGODB_URI` — MongoDB Atlas SRV connection string (`mongodb+srv://...`)
- `JWT_ACCESS_SECRET` (`>= 32` chars) and `OTP_PEPPER` (`>= 16` chars)
- `DEMO_COLLEGE_NAME`, `DEMO_COLLEGE_EMAIL_DOMAINS`, `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (for initial college & admin seeding)
- `PAYMENT_PROVIDER=mock` (offline demo) or `PAYMENT_PROVIDER=razorpay` with `RAZORPAY_MODE=test` (`rzp_test_*`)
- `PRIVATE_STORAGE_PROVIDER=local` for local dev (`s3` for hosted private deliverables/dispute evidence)

Key variable inside `client/.env`:
- `VITE_API_BASE_URL=http://localhost:5000/api/v1` (never place backend secrets in `VITE_*` variables)

### 4. Seed Demo College & Admin Account (Optional)
```bash
npm run seed:demo
```

### 5. Run Frontend & Backend Together
```bash
npm run dev
```
- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:5000/api/v1`
- **Liveness:** `GET http://localhost:5000/api/v1/health`
- **Readiness:** `GET http://localhost:5000/api/v1/health/ready` (`503` if MongoDB is disconnected)

---

## Verification, Testing & Maintenance Commands

```bash
npm --prefix server run test                 # 16 test files / 72 tests (MongoMemoryReplSet)
npm --prefix client run test                 # 11 test files / 53 tests (Vitest + jsdom)
npm run lint                                 # ESLint across client and server
npm run build                                # Vite production build (client/dist)
npm --prefix server audit                    # Full + dev dependency vulnerability check
npm --prefix client audit                    # Full + dev dependency vulnerability check
npm --prefix server run db:migrate -- --dry-run   # Read-only migration & index verification
npm --prefix server run db:init-indexes           # Non-destructive Mongoose index sync
npm run repair:admin-college-scope                # Idempotent college scope check/repair for seeded admin
```

### Verified Automated & Audit Baseline
- **Server Test Suite:** `16` files / `72` tests passing (`Vitest 5.1.2`, `mongodb-memory-server 12.0.0`)
- **Client Test Suite:** `11` files / `53` tests passing (`Vitest 5.1.2`, `React Testing Library`)
- **ESLint & Vite Build:** `PASS` (`0` errors; zero source maps or backend secrets in `client/dist/`)
- **Dependency Audits:** `0` vulnerabilities across both full `npm audit` and `npm audit --omit=dev` on `server/` and `client/`
- **Current Release Decision:** **`READY FOR CONTROLLED STAGING`** / **`NOT READY FOR PRODUCTION`** until external hosted steps (Render + Vercel live deployment, private S3/R2 bucket test, isolated Atlas restore drill, Razorpay Test Mode webhook delivery, and staging Admin MFA enrollment) are signed off in [Production Release Gate](./docs/PRODUCTION_RELEASE_GATE.md).

---

## Security Controls Implemented
- **Auth & Sessions:** `bcrypt` password hashing, short-lived JWT access tokens, rotating `HttpOnly` refresh cookies with reuse family revocation, optional Admin TOTP MFA + single-use recovery codes, and suspended-user blocking across login/reset/MFA.
- **Request & Input Hardening:** Helmet strict CSP (`checkout.razorpay.com`, `res.cloudinary.com`), exact-origin CORS, `Origin`/`Referer` CSRF guard + `Cache-Control: no-store` on auth/financial routes, recursive `$`/`.`/`__proto__` NoSQL sanitization, Zod 4 validation, and per-route `express-rate-limit` with `Retry-After` headers.
- **Storage & Financial Integrity:** Magic-byte + MIME + extension validation, path-traversal guards, fail-closed `APP_ENV=production` private storage without S3/R2, integer paise accounting, append-only deposit ledger, immutable `AuditLog` hooks, and redacted JSON logging.

---

## Documentation Index

- **Staging & Release Gate:** [Final Staging Baseline](./docs/FINAL_STAGING_BASELINE.md) • [Final Staging Verification](./docs/FINAL_STAGING_VERIFICATION.md) • [Staging Deployment Guide](./docs/STAGING_DEPLOYMENT_GUIDE.md) • [Production Release Gate](./docs/PRODUCTION_RELEASE_GATE.md)
- **Security & Operations:** [Security Audit](./docs/SECURITY_AUDIT.md) • [Security Implementation Plan](./docs/SECURITY_IMPLEMENTATION_PLAN.md) • [Security Checklist](./docs/SECURITY_CHECKLIST.md) • [Deployment Security](./docs/DEPLOYMENT_SECURITY.md) • [Dependency Vulnerability Report](./docs/DEPENDENCY_VULNERABILITY_REPORT.md) • [Database Backup & Recovery](./docs/DATABASE_BACKUP_AND_RECOVERY.md) • [Secret Rotation Runbook](./docs/SECRET_ROTATION_RUNBOOK.md) • [Incident Response](./docs/INCIDENT_RESPONSE.md) • [Production Readiness](./docs/PRODUCTION_READINESS.md)
- **Architecture & Domain Guides:** [Project Rules](./docs/PROJECT_RULES.md) • [Architecture](./docs/ARCHITECTURE.md) • [API Conventions](./docs/API_CONVENTIONS.md) • [Database Plan](./docs/DATABASE_PLAN.md) • [Auth Guide](./docs/AUTHENTICATION_GUIDE.md) • [Rental Guide](./docs/RENTAL_MARKETPLACE_GUIDE.md) • [Booking Engine](./docs/BOOKING_ENGINE_GUIDE.md) • [Payment Simulation](./docs/PAYMENT_SIMULATION_GUIDE.md) • [Razorpay Test Mode](./docs/RAZORPAY_TEST_MODE_GUIDE.md) • [Deposit Ledger](./docs/DEPOSIT_LEDGER_GUIDE.md) • [QR Handover](./docs/QR_HANDOVER_GUIDE.md) • [Dispute Management](./docs/DISPUTE_MANAGEMENT_GUIDE.md) • [Service Marketplace](./docs/SERVICE_MARKETPLACE_GUIDE.md) • [Service Provider](./docs/SERVICE_PROVIDER_GUIDE.md) • [Service Orders](./docs/SERVICE_ORDER_GUIDE.md) • [Service Payments](./docs/SERVICE_PAYMENT_INTEGRATION.md) • [College Demo Guide](./docs/COLLEGE_DEMO_GUIDE.md) • [Implementation Log](./docs/IMPLEMENTATION_LOG.md)
