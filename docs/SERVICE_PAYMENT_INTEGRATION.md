# CampusX Phase 6 — Service Payment Integration (Phase 5 Mock Provider Reuse)

> **Demo Simulation Notice:** CampusX reuses the Phase 5 `MOCK` payment gateway for Service Orders. **No real-money transfers, cards/UPI charges, or seller bank payouts exist.**

---

## 1. Backward-Compatible `Payment` Model Extension

`server/src/models/Payment.js` safely supports two targets via `targetType`:

- `targetType: 'BOOKING'` -> `bookingId`, `renterId`, `ownerId`, `itemId` required; `serviceOrderId` omitted.
- `targetType: 'SERVICE_ORDER'` -> `serviceOrderId`, `buyerId`, `providerId`, `serviceId` required; `bookingId` omitted.

Conditional partial unique indexes prevent null collisions and guarantee at most one `SUCCEEDED` payment per booking or per service order:

- `{ bookingId: 1 }` unique partial `{ status: 'SUCCEEDED', bookingId: { $type: 'objectId' } }`
- `{ serviceOrderId: 1 }` unique partial `{ status: 'SUCCEEDED', serviceOrderId: { $type: 'objectId' } }`
- Scoped idempotency indexes on `{ renterId: 1, idempotencyKey: 1 }` and `{ buyerId: 1, idempotencyKey: 1 }`.

---

## 2. Service Checkout & Outcome Handling

1. `POST /api/v1/service-orders/:id/checkout` (buyer-only, `ACCEPTED` or `PAYMENT_PENDING`):
   - Derives `serviceAmountPaise` and `totalPayablePaise` strictly from `order.priceSnapshot`.
   - Creates `Payment` (`targetType: 'SERVICE_ORDER'`, `status: 'INITIATED'`) and sets order to `PAYMENT_PENDING`.
2. `POST /api/v1/payments/:paymentId/mock-complete`:
   - Gated to `NODE_ENV` in `development`/`test` AND `MOCK_PAYMENTS_ENABLED=true` (`403 MOCK_PAYMENTS_DISABLED` otherwise).
   - **`SUCCEEDED`:** In a single MongoDB ACID transaction, marks `Payment -> SUCCEEDED`, `ServiceOrder -> IN_PROGRESS`, sets `paidAt`, `startedAt`, and timezone-aware `expectedDeliveryAt`, clears `holdExpiresAt`. **No `DepositHold` is created for service orders.**
   - **`FAILED`:** Marks `Payment -> FAILED` and reverts `ServiceOrder` to `ACCEPTED` if `holdExpiresAt > now` for retry.
3. **Unified Transaction History:** `GET /api/v1/payments/my` supports `?targetType=ALL|BOOKING|SERVICE_ORDER` and `?role=all|renter|owner|buyer|provider`.
