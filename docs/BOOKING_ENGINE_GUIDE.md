# CampusX – Booking Engine & Concurrency Guide (Phase 4)

This guide documents the Phase 4 timezone-aware date handling, availability calendar, integer-paise pricing engine, MongoDB replica-set transaction reservation lock, idempotency fingerprints, and automated hold-expiry scheduler.

---

## 1. Booking Lifecycle & Status Definitions

| Status | Meaning | Blocks Availability? |
| :--- | :--- | :--- |
| `REQUESTED` | Renter submitted a booking request; awaiting owner decision (`holdExpiresAt` = +24h default) | Yes (while `holdExpiresAt > now`) |
| `ACCEPTED` | Owner approved the reservation; awaiting Phase 5 checkout (`holdExpiresAt` = +24h default) | Yes (while `holdExpiresAt > now`) |
| `REJECTED` | Owner declined the request | No (dates released immediately) |
| `CANCELLED` | Renter cancelled before rental start date | No (dates released immediately) |
| `EXPIRED` | `REQUESTED` or `ACCEPTED` hold exceeded `holdExpiresAt` without progression | No (dates released) |

### Phase 5 Extension Note
In Phase 4, `ACCEPTED` is a temporary reservation awaiting checkout. In Phase 5, the lifecycle will extend to:
`ACCEPTED → PAYMENT_PENDING → CONFIRMED → ACTIVE → RETURN_REQUESTED / DISPUTED`
Once checkout succeeds (`CONFIRMED`), the temporary acceptance-hold expiry job will no longer expire the booking, and `BLOCKING_BOOKING_STATUSES` in `server/src/modules/bookings/availability.service.js` will include those confirmed/active lifecycle states.

---

## 2. Half-Open Date Intervals & Timezone Handling

- **College Timezone:** Defaults to `Asia/Kolkata` (`College.timezone` + `DEFAULT_CAMPUS_TIMEZONE`).
- **Date Format:** API accepts and returns calendar date-only strings (`YYYY-MM-DD`).
- **Half-Open Interval `[startAt, endAt)`:**
  - `startDate` is inclusive (`00:00:00.000` in college timezone converted to UTC via `date-fns-tz`).
  - `endDate` is exclusive (`00:00:00.000` in college timezone converted to UTC).
  - Example: `2026-12-10` to `2026-12-15` in `Asia/Kolkata` = `[2026-12-09T18:30:00.000Z, 2026-12-14T18:30:00.000Z)` → **5 rental days**.
  - Back-to-back bookings (`[Dec 10, Dec 15)` and `[Dec 15, Dec 18)`) do **not** conflict.

---

## 3. Conflict Formula

`existingBooking.startAt < requestedEndAt` **AND** `existingBooking.endAt > requestedStartAt`  
where `status ∈ ['REQUESTED', 'ACCEPTED']` AND `holdExpiresAt > now`.

---

## 4. Availability API

- **`GET /api/v1/rentals/:id/availability?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD`**
  - Enforces same-college access (`403` cross-college).
  - Clamps blocking intervals to the requested calendar window, merges overlapping/adjacent ranges, and returns **zero renter PII** (no names, emails, or booking IDs).
- **`POST /api/v1/rentals/:id/availability/check`** (`{ startDate, endDate }`)
  - Advisory check returning `{ available, rentalDays, timeZone, priceEstimate }` or `{ available: false, message }`.
  - Authoritative verification always runs inside the booking creation MongoDB transaction.

---

## 5. Atomic Reservation & MongoDB Transaction Strategy

1. **Replica-Set Requirement:** `verifyReplicaSetTransactionSupport()` verifies `hello.setName` or `isdbgrid` before starting booking writes; returns `503 TRANSACTION_UNAVAILABLE` if unsupported (no unsafe non-transactional fallback).
2. **Per-Item Write Lock (`RentalItem.bookingLockVersion`):** Inside a MongoDB snapshot transaction (`readConcern: 'snapshot'`, `writeConcern: { w: 'majority' }`), `createBooking()` reads `RentalItem` and performs a conditional `$inc: { bookingLockVersion: 1 }` matching the observed version (handling legacy listings where `bookingLockVersion` is unset/`0`).
3. **Authoritative Recheck:** After acquiring the item-level lock, the transaction repeats the overlap query (`findConflictingBooking`) and computes the immutable `priceSnapshot` from the DB listing before inserting `Booking`.
4. **Bounded Retries:** Transient transaction / `WriteConflict` errors retry up to 4 times using fresh transactions and fresh overlap checks.

---

## 6. Idempotency & Request Fingerprints

- `POST /api/v1/bookings` requires an `Idempotency-Key` header (8–128 chars).
- Server stores a SHA-256 `requestFingerprint` of `${itemId}|${startDate}|${endDate}` with a unique partial index on `{ renterId, idempotencyKey }`.
- Identical retries return the original booking (`200`, `idempotentReplay: true`); reusing the same key with different dates/item returns `409 IDEMPOTENCY_CONFLICT`.

---

## 7. Integer-Paise Pricing Engine (`pricing.service.js`)

- `dailyTotal = rentalDays * perDayPaise`
- If `perWeekPaise` exists: `weeklyPlan = Math.floor(rentalDays / 7) * perWeekPaise + (rentalDays % 7) * perDayPaise`
- `rentalTotalPaise = Math.min(dailyTotal, weeklyPlan)`
- `estimatedTotalPaise = rentalTotalPaise + depositPaise`
- Example: ₹50/day (`5000`), ₹250/week (`25000`), 5 days, ₹500 deposit (`50000`): `dailyTotal = 25000`, `weeklyPlan = 25000`, `rentalTotal = 25000` (₹250), `estimatedTotal = 75000` (₹750).

---

## 8. Owner Approval, Renter Cancellation & Expiry Scheduler

- `PATCH /api/v1/bookings/:id/accept` — Owner-only conditional update (`REQUESTED` + `holdExpiresAt > now` → `ACCEPTED` + fresh 24h hold).
- `PATCH /api/v1/bookings/:id/reject` — Owner-only (`REQUESTED` → `REJECTED`), immediately releasing dates.
- `PATCH /api/v1/bookings/:id/cancel` — Renter-only (`REQUESTED`/`ACCEPTED`/`PAYMENT_PENDING` before `startDate` → `CANCELLED` with required reason), immediately releasing dates and cancelling pending payment attempts.
- `server/src/jobs/expireBookings.job.js` (`node-cron` `* * * * *`) calls `expireStaleBookings()` to transition expired `REQUESTED`, `ACCEPTED`, and `PAYMENT_PENDING` holds to `EXPIRED` atomically (marking associated `INITIATED` payments `EXPIRED` and sweeping expired `HandoverToken` records) while leaving `CONFIRMED`, `ACTIVE`, `RETURN_REQUESTED`, `DISPUTED`, and `COMPLETED` records untouched.
- `DELETE /api/v1/rentals/:id` (archive) blocks archiving (`409 ACTIVE_BOOKING_HOLD_EXISTS`) while non-expired holds OR active/confirmed/disputed bookings (`CONFIRMED`, `ACTIVE`, `RETURN_REQUESTED`, `DISPUTED`) exist.
- See [PAYMENT_SIMULATION_GUIDE.md](./PAYMENT_SIMULATION_GUIDE.md), [DEPOSIT_LEDGER_GUIDE.md](./DEPOSIT_LEDGER_GUIDE.md), [QR_HANDOVER_GUIDE.md](./QR_HANDOVER_GUIDE.md), and [DISPUTE_MANAGEMENT_GUIDE.md](./DISPUTE_MANAGEMENT_GUIDE.md) for the complete Phase 5 post-acceptance lifecycle.

---

## 9. Testing Instructions

```bash
npm run test:server   # Runs health, auth, rental, booking, payment/deposit, and handover/dispute suites
npm run test:client   # Runs frontend routing, rental, booking, and Phase 5 UI suites
```
