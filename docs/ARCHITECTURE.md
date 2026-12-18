# CampusX – System Architecture

## 1. Architectural Pattern: Modular Monolith

CampusX separates the presentation tier (`client/`) and API tier (`server/`) within a single repository for clean development, independent builds, and clear academic presentation.

```
campusx/
├── client/          # React + Vite SPA (Tailwind CSS, React Router, TanStack Query)
├── server/          # Express.js REST API (Modular domain layout + Mongoose)
├── docs/            # Engineering rules, conventions, DB plan, guides & logs
└── package.json     # Root orchestrator using concurrently
```

---

## 2. Frontend Architecture (`client/`)

- **Entry & Routing (`src/app/`)**: `App.jsx` wraps the app in `QueryClientProvider`, `AuthProvider`, `RouterProvider`, and `Toaster`. `router.jsx` protects student, verified-student, and admin routes.
- **Authentication & API Client (`src/context/AuthContext.jsx`, `src/services/api.js`)**: In-memory Bearer JWT + HTTP-only refresh cookie with single-flight refresh retry on `401`.
- **Rentals Feature (`src/features/rentals/`)**: Listing CRUD, multi-image upload, search/filters/sort/pagination, rupee-to-paise validation.
- **Bookings Feature (`src/features/bookings/`)**:
  - `bookingApi.js`, `bookingSchemas.js`, `bookingDateUtils.js` (timezone-safe `YYYY-MM-DD` math), `bookingHooks.js`.
  - Components: `BookingCalendar`, `BookingSummary`, `BookingCard`, `BookingStatusBadge`, `BookingStatusTimeline`.
  - Pages: `RentalDetail` (live booking calendar), `MyBookings` (`/dashboard/bookings`), `IncomingBookingRequests` (`/dashboard/booking-requests`), `BookingDetail` (`/dashboard/bookings/:id`).

---

## 3. Backend Architecture (`server/`)

- `src/app.js`: Helmet, credentialed CORS, rate limiters, JSON/cookie parsers, `/uploads` static route, mounts `/api/v1/health`, `/api/v1/auth`, `/api/v1/users`, `/api/v1/colleges`, `/api/v1/admin`, `/api/v1/rentals`, `/api/v1/bookings`, and centralized error middleware.
- `src/server.js`: Connects MongoDB Atlas, runs idempotent college seeding, starts `expireBookings.job.js` (`node-cron`), and stops scheduler + closes DB cleanly on shutdown.
- `src/utils/dateHelpers.js`: Strict `YYYY-MM-DD` validation and `date-fns-tz` UTC ↔ `Asia/Kolkata` boundary conversion.
- `src/modules/bookings/`:
  - `pricing.service.js` — Integer-paise daily/weekly optimization + deposit estimate.
  - `availability.service.js` — Half-open `[startAt, endAt)` overlap detection, calendar range clamping/merging, advisory check.
  - `booking.service.js` — Replica-set transaction booking creation with `RentalItem.bookingLockVersion` optimistic lock, bounded retries, SHA-256 idempotency fingerprint, atomic accept/reject/cancel transitions.
  - `bookingExpiry.service.js` — Batch expiration of stale `REQUESTED`/`ACCEPTED` holds.
- `src/jobs/expireBookings.job.js`: Every-minute cron job (skipped in `NODE_ENV=test`).

---

## 4. Security & Concurrency Boundaries

- **Atomic Double-Booking Prevention:** Multi-document MongoDB replica-set transactions (`snapshot` read concern, `majority` write concern) + per-item `bookingLockVersion` conditional update + authoritative overlap recheck.
- **Idempotency:** Required `Idempotency-Key` header + SHA-256 `requestFingerprint` prevents duplicate bookings or mismatched key reuse.
- **Zero PII Leakage:** Availability responses return blocked date intervals only—never renter names, emails, or booking IDs.
- **Listing Archive Guard:** Archiving a `RentalItem` is rejected (`409`) while active non-expired booking holds or committed rentals exist.

---

## Phase 5 Transaction, Handover & Dispute Architecture

- **ACID Multi-Document Financial Writes:** All Phase 5 multi-document transitions (`Payment` completion → `Booking` confirmation → `DepositHold` + `DepositLedgerEntry`; Return QR consumption → `Booking` completion → `DepositHold` full refund + ledger; Dispute opening → deposit freeze + return token revocation; Admin dispute settlement → split/refund/forfeit + ledger + booking completion) run through `server/src/utils/transaction.js` with `readConcern: 'snapshot'` and `writeConcern: { w: 'majority' }`.
- **Environment-Gated Mock Gateway:** `Payment` simulation (`POST /api/v1/payments/:paymentId/mock-complete`) is isolated behind `payment.provider.js` / `mockPayment.provider.js` and strictly disabled unless `NODE_ENV` is `development`/`test` AND `MOCK_PAYMENTS_ENABLED=true`.
- **Hashed Single-Use Handover Tokens:** Plaintext pickup/return codes (`CAMPUSX:PICKUP:<token>` / `CAMPUSX:RETURN:<token>`) are returned once at creation and stored strictly as SHA-256 digests (`tokenHash`).
- **Private Evidence Stream:** Dispute evidence photos live outside `/uploads` (`server/private_uploads/disputes`) and stream exclusively through `GET /api/v1/disputes/:id/evidence/:evidenceId` after party or college-scoped admin authorization.

---

## Phase 6 Micro-Services & Service Orders Architecture

- **Unified Student Role:** Verified `STUDENT` users simultaneously offer skills (`ServiceProviderProfile`, `Service`) and commission services (`ServiceOrder`) without separate account roles, strictly isolated by `collegeId`.
- **Dual-Target Mock Payments:** `Payment` safely supports both `targetType: 'BOOKING'` and `'SERVICE_ORDER'` inside ACID transactions (`snapshot` readConcern, `majority` writeConcern), reusing `mockPayment.provider.js` without creating security deposits for service orders.
- **Private Service Order File Storage:** Reference attachments and deliverables save outside `/uploads` under `server/private_uploads/service_orders` with strict extension + MIME + magic-byte checks (`PDF`, `DOCX`, `PPTX`, `XLSX`, `PNG`, `JPG`, `JPEG`, `WEBP`), streamed via `GET /api/v1/service-orders/:id/files/:fileId`.
- **Atomic Revisions & Expiry:** Revisions are bounded atomically (`revisionCount < revisionsAllowedSnapshot`); `expireServiceOrders.job.js` sweeps expired `REQUESTED`, `ACCEPTED`, and `PAYMENT_PENDING` orders alongside stale `INITIATED` service payments.

---

## Phase 7 Real-Time Messaging, Notifications, Reviews & Moderation Extensions

- **Socket.io Real-Time Architecture:** `server/src/realtime/socket.js` attaches `Socket.io` to the Node HTTP server (`server/src/server.js`) using JWT access-token handshake verification, personal user rooms (`user:<userId>`), college-verified booking/order conversation rooms (`conversation:<conversationId>`), sliding-window per-socket message rate limiting (`SOCKET_MESSAGE_RATE_LIMIT_PER_MIN`), and a centralized `socketEmitter.js` helper so REST controllers and Socket listeners share identical domain services.
- **Notification Reliability:** `notificationTypes.js` centralizes all 18 `NOTIFICATION_TYPE` codes. Transactional flows (payments, QR handovers, disputes, report resolution) write `Notification` documents with `idempotencyKey` inside MongoDB transactions and emit real-time socket pushes strictly after commit; non-transactional lifecycle events persist notifications with idempotency keys and emit immediately afterward.
- **Completed-Transaction Reputation & Safe Profiles:** `review.service.js` permits reviews only on `COMPLETED` rentals or service orders by actual verified participants, enforces partial-unique review-per-transaction constraints, aggregates visible (`isHidden: false`) ratings and completed transaction counts live via MongoDB pipelines, and exposes `/api/v1/users/:userId/public-profile` without leaking emails, student IDs, or private verification documents.
- **College-Scoped Moderation:** `report.service.js` handles `USER`, `MESSAGE`, and `REVIEW` reports with snapshots, duplicate open-report guards, immutable `auditLog` entries, and transactional report resolution (`hideTargetReview`) scoped strictly to same-college `ADMIN` or `SUPER_ADMIN`.
- **Frontend Realtime & UI:** `SocketContext.jsx` manages resilient socket reconnection and TanStack Query cache invalidation while all chat (`/dashboard/messages`), notifications (`NotificationBell` + `/dashboard/notifications`), reviews (`/dashboard/reviews`, `ReviewForm` on completed detail views), student reputation (`/profile/:userId`), and moderation (`/admin/moderation`) workflows operate seamlessly over REST even if WebSockets are temporarily unavailable.

---

## Phase 8 Admin Analytics, Governance & Production Readiness

- **Role & Scope Architecture (`adminScope.js`):**
  - `ADMIN`: Strictly confined to their own assigned `collegeId`; attempting to pass another `collegeId` returns HTTP `403 CROSS_COLLEGE_ADMIN_FORBIDDEN`. Cannot modify `SUPER_ADMIN` or fellow `ADMIN` accounts or toggle global platform settings.
  - `SUPER_ADMIN`: May view platform-wide metrics or filter by any campus `collegeId`, manage global platform settings, and review cross-college activity.
  - `STUDENT`: Blocked from all `/api/v1/admin/*` routes (`403`).
- **Analytics Pipelines (`adminAnalytics.service.js`):** Uses bounded `Asia/Kolkata` date windows (max 366 days) and server-side MongoDB aggregation pipelines (`$group`, `$dateToString`, `$lookup`) instead of loading collections into memory. Percentage comparisons return `null` when previous period counts are `0` (never fabricated). Popularity & trending sections rank strictly from recorded bookings and service orders without synthetic view counters.
- **Append-Only Audit Logging (`AuditLog.js` + `adminAudit.service.js`):** Captures student verification approvals/rejections, account suspensions/restorations, rental/service moderation, dispute settlement, report resolution, review visibility toggles, CSV exports, and settings updates with automatic secret key redaction and Mongoose mutation/deletion pre-hooks.
- **CSV Export Safety (`adminExport.service.js`):** Rate-limited (`exportRateLimiter`), capped at `5000` rows per query, sanitized against CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`), stripped of private emails/student IDs/tokens, and audit-logged.
- **Production Readiness Layer:**
  - `env.js` exports `validateEnvConfig` and rejects production startup if `MONGODB_URI`, `JWT_ACCESS_SECRET`, `OTP_PEPPER`, `MAIL_MODE=smtp`, `COOKIE_SECURE=true`, `IMAGE_STORAGE_PROVIDER=cloudinary`, or non-wildcard `CLIENT_URL` are missing/unsafe, or if `MOCK_PAYMENTS_ENABLED=true`.
  - `requestContext.js` assigns `X-Request-Id` correlation headers on every HTTP response; `errorHandler.js` omits stack traces and internal leaks while tagging responses with `requestId`.
  - `db.js` monitors `disconnected` / `reconnected` / `error` connection lifecycle states operationally; `seedDemo.js` refuses execution when `NODE_ENV=production`.
  - Public `/uploads` static serving is active strictly when `IMAGE_STORAGE_PROVIDER=local && NODE_ENV !== 'production'`. Private files (`private_uploads/disputes`, `private_uploads/service_orders`) remain outside static paths and stream only through authorized endpoints.
- **Deployment-Readiness Checklist:**
  1. Set `NODE_ENV=production`, strong `JWT_ACCESS_SECRET` (>= 32 chars) & `OTP_PEPPER` (>= 16 chars), `COOKIE_SECURE=true`, explicit non-wildcard `CLIENT_URL`, and `MOCK_PAYMENTS_ENABLED=false`.
  2. Configure `MAIL_MODE=smtp` with real SMTP credentials and `IMAGE_STORAGE_PROVIDER=cloudinary` with Cloudinary credentials.
  3. Set `MONGODB_URI` to an Atlas replica-set cluster and verify IP access allowlists.
  4. Run `npm --prefix server run db:init-indexes` to create missing indexes safely without dropping data.
  5. Probe `/api/v1/health` (`200`) and `/api/v1/health/ready` (`200`) cleanly before opening traffic.

---

## Phase 9 Payment Provider Abstraction & Razorpay Test Mode Architecture

- **Provider Factory (`server/src/modules/payments/providers/`):**
  - `paymentProvider.interface.js`: validates the unified provider contract (`createOrder`, `fetchOrder`, `fetchPayment`, `verifyCheckoutSignature`, `verifyWebhookSignature`, `createRefund`, `fetchRefund`).
  - `mockPaymentProvider.js`: offline `MOCK` demo simulation provider for tests and offline demos (`PAYMENT_PROVIDER=mock`).
  - `razorpayPaymentProvider.js`: official `razorpay` Node.js SDK adapter constrained strictly to **Test Mode** (`RAZORPAY_MODE=test`, `rzp_test_*` keys) with `crypto.timingSafeEqual` HMAC-SHA256 checkout & webhook verification.
  - `paymentProviderFactory.js`: selects the active provider strictly from `PAYMENT_PROVIDER`; **never silently falls back** from Razorpay to Mock on gateway failure/misconfiguration.
- **No External Gateway HTTP Inside MongoDB Transactions:** Order creation (`createOrder`), payment inspection (`fetchPayment`), and refund submission (`createRefund`) run cleanly outside MongoDB transactions while state mutations (`Payment`, `Booking`, `ServiceOrder`, `DepositHold`, `DepositLedgerEntry`, `Refund`, `Notification`, `AuditLog`) execute in atomic `runInTransaction` blocks (`paymentStateTransitions.js`).
- **Authorized vs Captured Discipline:** Razorpay `authorized` payments update `Payment.status = 'AUTHORIZED'` only and **never** confirm bookings, create deposit holds, or start service orders until `captured` is verified via `/payments/razorpay/verify`, `/payments/:id/status` reconciliation, or raw-body `payment.captured` / `order.paid` webhooks.
- **Raw-Body Idempotent Webhook Inbox (`webhook.routes.js`):** Mounted at `/api/v1/webhooks/razorpay` **before** `express.json()` using `express.raw({ type: 'application/json' })` so `X-Razorpay-Signature` verifies against unmodified request bytes and `RazorpayWebhookEvent` guarantees idempotency across retries and out-of-order deliveries.
- **Refund & Virtual Deposit Separation:** Gateway refunds (`POST /api/v1/payments/:paymentId/refunds`) only apply to captured `RAZORPAY` test payments, enforce remaining refundable balance and business-rule eligibility, and never run for uncollected zero-deposit holds or `MOCK` payments.

---

## Phase 10 Staging Separation, Proxy Hardening & Final Readiness Architecture

- **Explicit Deployment Tier (`APP_ENV=development|staging|production`):** Decouples Node runtime optimization (`NODE_ENV`) from deployment safety policies so hosted staging environments running `NODE_ENV=production` + `APP_ENV=staging` can validate Razorpay Test Mode safely while `APP_ENV=production` rejects `MOCK`, `RAZORPAY_MODE=test`, console mail, and local image storage.
- **Proxy & Cookie Readiness:** `app.set('trust proxy', 1)` is active in `staging` and `production` for accurate rate-limiting and TLS cookie handling behind cloud load balancers; `COOKIE_SAME_SITE=none` strictly enforces `COOKIE_SECURE=true` for cross-origin SPAs.
- **SPA Routing Fallback:** `client/vercel.json` rewrites client routes cleanly to `/index.html`. See [STAGING_DEPLOYMENT_GUIDE.md](./STAGING_DEPLOYMENT_GUIDE.md) and [SECURITY_CHECKLIST.md](./SECURITY_CHECKLIST.md).

---

## Hybrid E-Commerce Marketplace Architecture ("Rent. Buy. Sell. Share. Earn. Connect.")

- **Single-College Unified Catalog (`RentalItem` extension):** Preserves all Phase 3–12 rental indexes, bookings, and handovers while introducing `sellerType` (`STUDENT` | `COLLEGE`), `listingType` (`SALE` | `RENT` | `SALE_AND_RENT`), inventory counters (`stockQuantity`, `availableQuantity`, `reservedQuantity`, `soldQuantity`), and a gated `moderationStatus` approval queue. Individual Admin identities on `COLLEGE` listings are masked publicly as Official College Store while retaining `createdBy` in internal audit records.
- **Atomic Purchase Orders & Inventory Concurrency (`purchaseOrder.service.js` + `paymentStateTransitions.js`):** Order creation reserves inventory atomically inside MongoDB multi-document transactions (`$gte: quantity` guard preventing negative stock), honors `Idempotency-Key` deduplication, creates `PurchaseOrder` snapshots + `Payment` records (`targetType: 'PURCHASE'`), finalizes `reservedQuantity -> soldQuantity` upon captured Razorpay Test Mode or Mock payment, restores stock cleanly on cancellation or stale reservation expiry (`expireBookings.job.js`), and blocks DPDP account erasure while orders remain open.
