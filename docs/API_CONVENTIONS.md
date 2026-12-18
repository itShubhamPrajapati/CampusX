# CampusX – API Conventions

All REST endpoints under `/api/v1` adhere to these conventions so frontend clients, automated tests, and faculty evaluators experience predictable responses.

---

## 1. Base URL

- Development: `http://localhost:5000/api/v1`
- Versioning prefix: `/api/v1`

---

## 2. Standard Success Response

```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": {},
  "meta": null
}
```

---

## 3. Standard Error Response

```json
{
  "success": false,
  "message": "A readable error message",
  "code": "ERROR_CODE",
  "errors": null
}
```

---

## 4. Standard HTTP Status Codes

| Status | Meaning | Typical Usage |
| :--- | :--- | :--- |
| `200 OK` | Success | Standard `GET`, `PATCH`, `POST` query/transition, `DELETE` success |
| `201 Created` | Resource created | Registration, Rental draft (`POST /rentals`), Booking request (`POST /bookings`) |
| `400 Bad Request` | Invalid input / state | Invalid date/duration, self-booking, invalid OTP, invalid image, archived edit |
| `401 Unauthorized` | Authentication failed | Missing/expired access token, invalid credentials, invalid/reused refresh cookie |
| `403 Forbidden` | Authorization failed | Suspended account, unverified student, cross-college access, non-owner/non-renter action |
| `404 Not Found` | Resource missing | Unknown route or missing/unavailable listing or booking ID |
| `409 Conflict` | Conflict | Overlapping booking dates, idempotency key mismatch, active holds blocking archive, expired booking |
| `422 Unprocessable Entity` | Validation error | Zod request validation failure |
| `429 Too Many Requests` | Rate limited / cooldown | Rate limiter, OTP cooldown/max attempts |
| `502 Bad Gateway` | External provider error | Email or Cloudinary upload failure |
| `503 Service Unavailable` | Dependency unavailable | MongoDB disconnected or replica-set transaction infrastructure unavailable |

---

## 5. Data Format Rules

- **Timestamps:** UTC ISO 8601 (`2026-12-05T05:05:00.000Z`), displayed in `Asia/Kolkata`.
- **Booking Calendar Inputs:** Date-only `YYYY-MM-DD` strings interpreted in college timezone (`Asia/Kolkata`).
- **Booking Intervals:** Half-open intervals `[startAt, endAt)`.
- **Money:** Integer paise (`₹150.00` → `15000`).

---

## 6. Implemented Endpoints

### Health (Phase 1)
- `GET /api/v1/health`, `GET /api/v1/health/ready`

### Authentication, Users, Colleges & Admin (Phase 2)
- `POST /api/v1/auth/register`, `/verify-email`, `/resend-verification`, `/login`, `/refresh`, `/logout`, `GET /me`, `POST /forgot-password`, `/reset-password`
- `GET/PATCH /api/v1/users/profile`, `POST /verification`, `GET /verification-status`, `GET /marketplace-eligibility`
- `GET /api/v1/colleges/public`
- `GET /api/v1/admin/verifications`, `GET /verifications/:userId`, `PATCH /verifications/:userId/approve`, `PATCH /verifications/:userId/reject`

### Rental Marketplace & Availability (Phases 3 & 4, `authenticate` + `requireVerifiedStudent`)
- `POST /api/v1/rentals`, `GET /api/v1/rentals`, `GET /api/v1/rentals/my-listings`, `GET/PATCH/DELETE /api/v1/rentals/:id`
- `POST /api/v1/rentals/:id/images`, `DELETE /api/v1/rentals/:id/images/:imageId`, `PATCH /api/v1/rentals/:id/publish`, `PATCH /api/v1/rentals/:id/status`
- `GET /api/v1/rentals/:id/availability?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD` — Calendar blocked ranges (`200`)
- `POST /api/v1/rentals/:id/availability/check` — Advisory date availability & integer-paise price estimate (`200`)

### Smart Rental Bookings (Phase 4, `authenticate` + `requireVerifiedStudent`)
- `POST /api/v1/bookings` — Atomic transactional booking creation (requires `Idempotency-Key` header, `201` or `200` idempotent replay)
- `GET /api/v1/bookings/my` — Paginated renter bookings with status filter (`200`)
- `GET /api/v1/bookings/received` — Paginated owner incoming requests with status filter (`200`)
- `GET /api/v1/bookings/:id` — Booking details + `statusHistory` for renter or owner only (`200`)
- `PATCH /api/v1/bookings/:id/accept` — Owner accepts non-expired `REQUESTED` booking (`200`)
- `PATCH /api/v1/bookings/:id/reject` — Owner rejects `REQUESTED` booking & releases dates (`200`)
- `PATCH /api/v1/bookings/:id/cancel` — Renter cancels `REQUESTED`/`ACCEPTED`/`PAYMENT_PENDING` booking before `startDate` (`200`)

### Phase 5 Payments, Deposits, Handovers & Disputes

- `POST /api/v1/bookings/:id/checkout` — Renter initiates idempotent demo checkout (`201`/`200`)
- `POST /api/v1/payments/:paymentId/mock-complete` — Renter simulates `SUCCEEDED`/`FAILED` outcome in dev/test only (`200`)
- `GET /api/v1/payments/my` & `GET /api/v1/payments/:id` — Scoped simulated payment records (`200`)
- `GET /api/v1/deposits/my`, `GET /api/v1/deposits/:bookingId`, `GET /api/v1/deposits/:bookingId/ledger` — Virtual security deposit holds and append-only ledger (`200`)
- `GET /api/v1/bookings/:id/handover` — Sanitized handover token audit status (`200`)
- `POST /api/v1/bookings/:id/handover/pickup-token` & `POST /api/v1/handovers/pickup/consume` — Owner issues pickup QR (`201`), renter consumes (`200`)
- `POST /api/v1/bookings/:id/handover/return-token` & `POST /api/v1/handovers/return/consume` — Renter issues return QR (`201`), owner confirms return & refunds deposit (`200`)
- `POST /api/v1/bookings/:id/disputes` & `POST /api/v1/disputes/:id/respond` — Multipart private evidence dispute filing & counterparty responses (`201`/`200`)
- `GET /api/v1/disputes/my`, `GET /api/v1/disputes/:id`, `GET /api/v1/disputes/:id/evidence/:evidenceId` — Scoped dispute thread & protected private evidence stream (`200`)
- `GET /api/v1/admin/disputes`, `GET /api/v1/admin/disputes/:id`, `PATCH /api/v1/admin/disputes/:id/review`, `POST /api/v1/admin/disputes/:id/resolve` — College-scoped admin moderation & atomic deposit settlement (`200`)

### Phase 6 Service Provider Profiles, Listings & Service Orders

- `GET /api/v1/service-profiles/me`, `POST /api/v1/service-profiles`, `PATCH /api/v1/service-profiles/me` — Verified student skill & bio profile management (`200`/`201`)
- `POST /api/v1/service-profiles/me/portfolio` & `DELETE /api/v1/service-profiles/me/portfolio/:itemId` — Portfolio image showcase management (`201`/`200`)
- `GET /api/v1/service-profiles/:userId` — Same-college safe public provider profile & active services (`200`)
- `POST /api/v1/services`, `GET /api/v1/services`, `GET /api/v1/services/my-listings`, `GET /api/v1/services/:id`, `PATCH /api/v1/services/:id`, `POST /api/v1/services/:id/images`, `DELETE /api/v1/services/:id/images/:imageId`, `PATCH /api/v1/services/:id/publish`, `PATCH /api/v1/services/:id/status`, `DELETE /api/v1/services/:id` — Service lifecycle & college-scoped discovery
- `POST /api/v1/service-orders` — Buyer submits requirements + optional private reference files with `Idempotency-Key` (`201`/`200`)
- `GET /api/v1/service-orders/my`, `GET /api/v1/service-orders/received`, `GET /api/v1/service-orders/:id` — Buyer/provider scoped order views (`200`)
- `PATCH /api/v1/service-orders/:id/accept`, `PATCH /api/v1/service-orders/:id/reject`, `PATCH /api/v1/service-orders/:id/cancel` — Provider accept/reject & eligible unpaid cancellation (`200`)
- `POST /api/v1/service-orders/:id/checkout` — Buyer initiates simulated `SERVICE_ORDER` checkout (`201`/`200`)
- `POST /api/v1/service-orders/:id/deliver`, `POST /api/v1/service-orders/:id/revision`, `POST /api/v1/service-orders/:id/complete` — Private file delivery, capped revision requests & buyer completion (`200`)
- `GET /api/v1/service-orders/:id/files/:fileId` — Authorized private download stream for buyer, provider, or college admin (`200`)

### Phase 7 Endpoints (Messaging, Notifications, Reviews, Reputation & Moderation)

#### Real-Time Chat Conversations (`/api/v1/conversations`)
- `POST /api/v1/conversations` — Ensure or reuse booking/service-order conversation for verified participants (`201` created / `200` reused)
- `GET /api/v1/conversations` — List caller's conversations with `otherParticipant` and unread counts (`200`)
- `GET /api/v1/conversations/:id` — Get single conversation details for participant (`200`)
- `GET /api/v1/conversations/:id/messages` — Paginated chronological chat history (`200`)
- `POST /api/v1/conversations/:id/messages` — Send plain-text message with optional `clientMessageId` deduplication (`201` / `200` duplicate)
- `PATCH /api/v1/conversations/:id/read` — Mark unread peer messages as read and emit read receipt (`200`)
- `POST /api/v1/conversations/:id/archive` — Archive conversation for caller (`200`)

#### Socket.io Authentication & Event Contracts
- **Handshake Auth:** Client connects with `auth: { token: "<JWT_ACCESS_TOKEN>" }` (or `Authorization: Bearer <token>`). Invalid/expired tokens or suspended accounts are rejected with `INVALID_OR_EXPIRED_TOKEN` / `ACCOUNT_SUSPENDED`.
- **Rooms:** Auto-joins `user:<userId>` for personal `notification:new`, `notification:unread-count`, and `conversation:updated`; `conversation:join` verifies `VERIFIED` student status + same-college participant membership before joining `conversation:<conversationId>`.
- **Events:** `conversation:join` (ack), `conversation:leave` (ack), `message:send` (rate-limited by `SOCKET_MESSAGE_RATE_LIMIT_PER_MIN`, deduplicated by `clientMessageId`, ack), `message:new` (room broadcast), `message:read` (ack + room receipt), `typing:start`, `typing:stop`.

#### Notification Types (`NOTIFICATION_TYPE`)
- Rentals: `RENTAL_BOOKING_REQUESTED`, `RENTAL_BOOKING_ACCEPTED`, `RENTAL_BOOKING_REJECTED`, `RENTAL_PAYMENT_CONFIRMED`, `RENTAL_HANDOVER_COMPLETED`, `RENTAL_RETURN_REQUESTED`, `RENTAL_DISPUTE_CREATED`, `RENTAL_BOOKING_COMPLETED`
- Services: `SERVICE_ORDER_REQUESTED`, `SERVICE_ORDER_ACCEPTED`, `SERVICE_ORDER_REJECTED`, `SERVICE_PAYMENT_CONFIRMED`, `SERVICE_DELIVERY_SUBMITTED`, `SERVICE_REVISION_REQUESTED`, `SERVICE_ORDER_COMPLETED`
- Messaging, Reviews & System: `NEW_MESSAGE`, `NEW_REVIEW`, `SYSTEM_ANNOUNCEMENT`

#### Phase 7 Environment Variables
- `SOCKET_MESSAGE_RATE_LIMIT_PER_MIN` (default `30`, range `5..300`)
- `REVIEW_EDIT_WINDOW_MINUTES` (default `15`, range `0..1440`)

---

### Phase 8 Endpoints (Admin Analytics, Oversight, Exports, Audit Logs & Settings)

#### Platform Public Status
- `GET /api/v1/platform-settings/public` — Non-sensitive announcements, maintenance mode banner, and feature availability flags (`200`)

#### Admin Permission Matrix
- `ADMIN`: College-scoped analytics, user directory, student verification, suspension/restoration (`STUDENT` only in own college), rental/service listing moderation, read-only transaction oversight, disputes/reports moderation, audit logs, CSV exports (`text/csv`), and own-college announcement settings (`200`/`403`).
- `SUPER_ADMIN`: All `ADMIN` capabilities across all colleges or filtered by `collegeId`, plus `GLOBAL` platform availability/maintenance toggles (`maintenanceMode`, `rentalsEnabled`, `servicesEnabled`, `registrationEnabled`).
- `STUDENT`: Blocked from all `/api/v1/admin/*` endpoints (`403`).

#### Analytics Endpoints (`/api/v1/admin/analytics/*`, `preset=7d|30d|90d|academic_year|custom`, max 366 days)
- `GET /api/v1/admin/analytics/overview` — Current snapshot KPIs, period comparisons, and simulated finance summary (`200`)
- `GET /api/v1/admin/analytics/users` — Registrations (`createdAt`), verification growth (`verificationReviewedAt`), verification/year/department breakdowns (`200`)
- `GET /api/v1/admin/analytics/rentals` — Rental status/category/condition distributions + trending items by booking requests (`200`)
- `GET /api/v1/admin/analytics/services` — Service status/category distributions + trending services & active contributors (`200`)
- `GET /api/v1/admin/analytics/bookings` — Booking activity series (`requestedAt`), status breakdown, duration metrics (`200`)
- `GET /api/v1/admin/analytics/service-orders` — Order activity series (`requestedAt`), status breakdown, revision summary (`200`)
- `GET /api/v1/admin/analytics/disputes` — Dispute trends (`createdAt`), status & resolution breakdowns (`200`)
- `GET /api/v1/admin/analytics/reviews` — Rating distribution (`1..5`), review trends (`createdAt`), visible vs moderated counts (`200`)

#### Admin Management, Oversight, Exports & Settings
- `GET /api/v1/admin/colleges` — Scoped college options for dashboard filters (`200`)
- `GET /api/v1/admin/users`, `GET /api/v1/admin/users/:userId`, `PATCH /api/v1/admin/users/:userId/status` — Paginated non-PII student management & audited suspend/restore (`200`)
- `GET /api/v1/admin/rentals`, `PATCH /api/v1/admin/rentals/:id/status` — Rental catalog moderation (`PAUSED`/`ARCHIVED` with active hold guard & audit log) (`200`)
- `GET /api/v1/admin/services`, `PATCH /api/v1/admin/services/:id/status` — Service catalog moderation (`PAUSED`/`ARCHIVED` with active order guard & audit log) (`200`)
- `GET /api/v1/admin/transactions` — Read-only paginated oversight (`tab=bookings|serviceOrders|payments|depositHolds`) with simulated disclaimers (`200`)
- `GET /api/v1/admin/audit-logs` — Append-only audit log queries with action/target/date filters (`200`)
- `GET /api/v1/admin/exports/:dataset` — Rate-limited formula-escaped non-PII CSV downloads (`students`, `rentals`, `services`, `bookings`, `service-orders`, `reviews`, `disputes`) (`200`)
- `GET /api/v1/admin/settings`, `PATCH /api/v1/admin/settings` — Scoped college announcements (`ADMIN`/`SUPER_ADMIN`) and global availability toggles (`SUPER_ADMIN` only) (`200`)

#### Phase 8 Environment Variables
- `LOG_LEVEL` (`error|warn|info|debug`, default `info` in dev, `warn` in production, `error` in test)

#### In-App Notifications (`/api/v1/notifications`)
- `GET /api/v1/notifications` — List caller's notifications (`unreadOnly`, pagination, unread count) (`200`)
- `GET /api/v1/notifications/unread-count` — Retrieve current unread badge count (`200`)
- `PATCH /api/v1/notifications/read-all` — Mark all unread notifications read (`200`)
- `PATCH /api/v1/notifications/:id/read` — Mark owned notification read (`200`)
- `DELETE /api/v1/notifications/:id` — Delete owned notification (`200`)

#### Reviews & Student Public Reputation (`/api/v1/reviews`, `/api/v1/users`)
- `POST /api/v1/reviews` — Submit rating (`1..5`) + optional comment on a `COMPLETED` rental booking or service order (`201`)
- `GET /api/v1/reviews/eligible` — Check specific transaction eligibility or list completed items awaiting review (`200`)
- `GET /api/v1/reviews/my` — List caller's authored reviews (`200`)
- `GET /api/v1/reviews/user/:userId` — List non-hidden reviews & reputation summary for a same-college student (`200`)
- `GET /api/v1/reviews/:id` — Fetch single review respecting moderation visibility (`200`)
- `PATCH /api/v1/reviews/:id` — Edit comment within `REVIEW_EDIT_WINDOW_MINUTES` while keeping rating immutable (`200`)
- `GET /api/v1/users/:userId/public-profile` — Privacy-safe same-college student reputation profile + aggregated stats + recent public reviews (`200`)

#### Safety Reporting & College-Scoped Admin Moderation (`/api/v1/reports`, `/api/v1/admin`)
- `POST /api/v1/reports` — Submit `USER`, `MESSAGE`, or `REVIEW` report (verified students, duplicate open guard) (`201`)
- `GET /api/v1/reports/my` — List caller's submitted reports (`200`)
- `GET /api/v1/admin/reports` — College-scoped moderation queue (`ADMIN` / `SUPER_ADMIN`) (`200`)
- `GET /api/v1/admin/reports/:id` — Report detail + live target context excerpt (`200`)
- `PATCH /api/v1/admin/reports/:id/status` — Transition report status (`UNDER_REVIEW` / `RESOLVED` / `DISMISSED`) with `auditLog` and optional transactional `hideTargetReview` (`200`)
- `PATCH /api/v1/admin/reviews/:id/visibility` — Hide or restore a same-college review (`200`)

---

### Phase 9 Razorpay Test Mode & Unified Payment Endpoints

#### Checkout Order Initiation (Shared Routes)
- `POST /api/v1/bookings/:id/checkout` — Supports `PAYMENT_PROVIDER=mock` (offline demo simulation) or `PAYMENT_PROVIDER=razorpay` (server-authoritative INR paise Razorpay Test order creation + safe frontend checkout payload; never returns `keySecret` or `webhookSecret`) (`201` new / `200` idempotent)
- `POST /api/v1/service-orders/:id/checkout` — Supports `PAYMENT_PROVIDER=mock` or `PAYMENT_PROVIDER=razorpay` for accepted service orders (`201` new / `200` idempotent)

#### Verification, Reconciliation & Test Refunds (`/api/v1/payments`)
- `POST /api/v1/payments/razorpay/verify` — Verifies HMAC-SHA256 Checkout signature and fetches authoritative gateway payment state (`200` captured / failed, `202` authorized awaiting capture without premature confirmation)
- `GET /api/v1/payments/:paymentId/status` — Participant or college-scoped admin status check & gateway reconciliation after Checkout dismissal/timeouts (`200`)
- `POST /api/v1/payments/:paymentId/refunds` — Admin/Super-Admin test-mode full or partial refund for eligible captured Razorpay payments (`DISPUTE_SETTLEMENT`, `BOOKING_CANCELLATION`, `SERVICE_ORDER_CANCELLATION`, `ADMIN_ADJUSTMENT`; supports `Idempotency-Key`) (`201` / `200`)
- `GET /api/v1/payments/:paymentId/refunds` — Authorized participant/admin refund history for a payment (`200`)

#### Webhooks (`/api/v1/webhooks`)
- `POST /api/v1/webhooks/razorpay` — Raw-body endpoint (mounted before `express.json()`) validating `X-Razorpay-Signature` with `RAZORPAY_WEBHOOK_SECRET` and deduplicating `x-razorpay-event-id` via `RazorpayWebhookEvent` (`200`)

#### Phase 9–10 Environment Variables
- `APP_ENV` (`development` | `staging` | `production`, defaults to `production` if `NODE_ENV=production` else `development`)
- `PAYMENT_PROVIDER` (`mock` | `razorpay`, default `mock` in dev/test; test-mode Razorpay & mock both forbidden in `APP_ENV=production`)
- `ALLOW_MOCK_PAYMENTS_IN_STAGING` (`true` | `false`, default `false`; required if `PAYMENT_PROVIDER=mock` in `APP_ENV=staging`)
- `RAZORPAY_MODE` (`test` only in Phases 9–10; rejected when `APP_ENV=production`)
- `RAZORPAY_CURRENCY` (`INR`)
- `RAZORPAY_KEY_ID` (public Test Key ID `rzp_test_*`; required when `PAYMENT_PROVIDER=razorpay`)
- `RAZORPAY_KEY_SECRET` (server-only Test Key Secret; never returned to client)
- `RAZORPAY_WEBHOOK_SECRET` (server-only Webhook Secret; never returned to client)

---

### Hybrid E-Commerce Marketplace & Official College Store Endpoints

- `GET /api/v1/marketplace/products` — Unified campus product catalog (`mode: buy|rent|all`, `sellerType`, `listingType`, `category`, `condition`, `minPrice`, `maxPrice`, `inStockOnly`, `sort`, `page`, `limit`)
- `GET /api/v1/marketplace/products/:id` — Single product detail with Official College Store seller masking (`200`)
- `GET /api/v1/marketplace/my/listings`, `GET /api/v1/marketplace/my/summary` — Student listing inventory & order summary
- `POST /api/v1/marketplace/listings`, `PATCH /api/v1/marketplace/listings/:id`, `POST /api/v1/marketplace/listings/:id/images`, `PATCH /api/v1/marketplace/listings/:id/submit`, `PATCH /api/v1/marketplace/listings/:id/status`, `DELETE /api/v1/marketplace/listings/:id` — Student hybrid listing lifecycle with prohibited-item guard & moderation submission
- `GET /api/v1/college-store/info`, `GET /api/v1/college-store/products`, `GET /api/v1/college-store/products/:id` — Public campus storefront info & inventory
- `POST /api/v1/purchase-orders` (supports `Idempotency-Key`), `GET /api/v1/purchase-orders/my`, `GET /api/v1/purchase-orders/:id`, `PATCH /api/v1/purchase-orders/:id/status`, `POST /api/v1/purchase-orders/:id/cancel`, `POST /api/v1/purchase-orders/:id/checkout` — Atomic inventory reservation, Test Mode / Mock checkout, fulfillment, cancellation, and refund restoration
- `GET /api/v1/admin/college-store/analytics|products|orders|bookings`, `POST|PATCH /api/v1/admin/college-store/products*`, `PATCH|POST /api/v1/admin/college-store/orders/:id/*`, `PATCH|POST /api/v1/admin/college-store/bookings/:id/*` — Admin-scoped Official College Store CRUD, order fulfillment, rental bookings & QR handover (`403` for students)
- `PATCH /api/v1/admin/rentals/:id/moderation` — Approve (`ACTIVE`), reject, or suspend student marketplace listings with audit log & seller notification
