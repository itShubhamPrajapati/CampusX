# CampusX Phase 5 — Mock Payment Simulation Guide

> **Academic Demonstration Notice**
> CampusX uses a **Mock Payment Provider (`MOCK`)** for local development, faculty evaluation, and automated testing. **No real-money transfers, UPI mandates, cards, Razorpay/Stripe gateways, or seller payouts occur.**

---

## 1. Safety Guarantees & Environment Gate

1. Checkout initiation (`POST /api/v1/bookings/:id/checkout`) and completion (`POST /api/v1/payments/:paymentId/mock-complete`) are explicitly guarded:
   - `NODE_ENV` must be `'development'` or `'test'`
   - `MOCK_PAYMENTS_ENABLED=true`
   - Any call in `production` fails immediately with `403 MOCK_PAYMENTS_DISABLED`.
2. **Authoritative Pricing Snapshot:** All amounts (`rentalAmountPaise`, `depositAmountPaise`, `totalPayablePaise`) are copied strictly on the server from `booking.priceSnapshot` (`rentalTotalPaise`, `depositPaise`, `estimatedTotalPaise`). Client-supplied price fields are ignored.
3. **Single-Success Guarantee:** A MongoDB partial unique index on `Payment` (`{ bookingId: 1 }` where `status: 'SUCCEEDED'`) prevents duplicate successful payments per booking even under race conditions.
4. **Idempotency-Key Support:** Checkout accepts an optional `Idempotency-Key` header, stores a SHA-256 `requestFingerprint`, replays identical calls safely, and returns `409 IDEMPOTENCY_KEY_CONFLICT` if reused with a different booking or payment method.

---

## 2. Transaction Flow

1. **Accepted Hold:** Owner accepts booking (`REQUESTED -> ACCEPTED`, preserving `holdExpiresAt`).
2. **Checkout Initiation:** Renter starts simulated checkout -> Booking moves `ACCEPTED -> PAYMENT_PENDING`, creates `Payment` (`status: 'INITIATED'`, `provider: 'MOCK'`, `providerPaymentId: 'MOCKPAY_...'`, `isDemoSimulation: true`).
3. **Simulated Outcome:**
   - **`FAILED`:** `Payment -> FAILED`, and if `holdExpiresAt > now`, booking reverts `PAYMENT_PENDING -> ACCEPTED` so the renter can retry before expiry.
   - **`SUCCEEDED`:** Single MongoDB ACID transaction (`readConcern: snapshot`, `writeConcern: majority`):
     - `Payment -> SUCCEEDED` with receipt `CX-DEMO-XXXXXXXX`.
     - `Booking -> CONFIRMED`, clears `holdExpiresAt = null`, sets `confirmedAt`.
     - Creates `DepositHold` + append-only `DepositLedgerEntry`.
4. **Expiry Sweep:** `expireStaleBookings` expires stale `PAYMENT_PENDING` holds and marks associated `INITIATED` payments as `EXPIRED`.

---

## 3. Phase 6 Extension — Service Order Mock Checkout (`targetType: 'SERVICE_ORDER'`)

- `Payment.targetType` supports both `'BOOKING'` and `'SERVICE_ORDER'` using distinct conditional partial unique indexes (`bookingId: { $type: 'objectId' }` and `serviceOrderId: { $type: 'objectId' }`).
- `POST /api/v1/service-orders/:id/checkout` moves `ACCEPTED -> PAYMENT_PENDING` with `totalPayablePaise = order.priceSnapshot.totalPaise` and **no `DepositHold`**.
- `POST /api/v1/payments/:paymentId/mock-complete` transitions `SERVICE_ORDER` atomically to `IN_PROGRESS` (`paidAt`, `startedAt`, `expectedDeliveryAt`) on `SUCCEEDED`, or reverts to `ACCEPTED` for retry on `FAILED`. See [SERVICE_PAYMENT_INTEGRATION.md](./SERVICE_PAYMENT_INTEGRATION.md).
