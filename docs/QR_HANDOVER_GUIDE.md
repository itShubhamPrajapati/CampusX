# CampusX Phase 5 — QR Pickup & Return Handover Guide

## 1. Cryptographic Single-Use Token Architecture

- Tokens are generated with `crypto.randomBytes(32).toString('base64url')`.
- **Plaintext tokens are never persisted.** Only `tokenHash = SHA-256(rawToken)` (`select: false`) and a 6-character `tokenHint` are stored in `HandoverToken`.
- QR code SVG payload format:
  - Pickup: `CAMPUSX:PICKUP:<rawToken>`
  - Return: `CAMPUSX:RETURN:<rawToken>`
- Both camera scanning (`html5-qrcode`, dynamically imported) and manual opaque fallback code entry accept either the `CAMPUSX:<TYPE>:<token>` string or the raw `<token>`.
- Default TTL: `QR_HANDOVER_TTL_MINUTES=10`. Regenerating a token automatically marks any previous `ACTIVE` token of that type as `REVOKED`.

---

## 2. Pickup Flow (`CONFIRMED -> ACTIVE`)

1. **Owner** generates Pickup QR (`POST /api/v1/bookings/:id/handover/pickup-token`).
   - Enforces `booking.ownerId === user.id`, `booking.status === 'CONFIRMED'`, and `startDate <= todayLocal <= endDate` in campus timezone.
2. **Renter** scans or enters the code (`POST /api/v1/handovers/pickup/consume`).
   - Executed inside a MongoDB transaction:
     - Verifies `type === 'PICKUP'`, `expectedConsumerId === renterId`, `status === 'ACTIVE'`, `expiresAt > now`.
     - Atomically marks `HandoverToken` `CONSUMED` and transitions `Booking` `CONFIRMED -> ACTIVE`.

---

## 3. Return Flow (`ACTIVE | RETURN_REQUESTED -> COMPLETED`)

1. **Renter** generates Return QR (`POST /api/v1/bookings/:id/handover/return-token`).
   - Transitions `ACTIVE -> RETURN_REQUESTED` if needed and revokes prior return tokens.
2. **Owner** inspects the returned item, then scans or enters the return code (`POST /api/v1/handovers/return/consume`).
   - Executed inside a MongoDB transaction:
     - Marks `HandoverToken` `CONSUMED`.
     - Transitions `Booking` to `COMPLETED`.
     - Releases `DepositHold` (`REFUNDED`, full amount) and writes `DEPOSIT_FULL_REFUND` ledger entry.
   - Blocked automatically if the booking has entered `DISPUTED` (any open `RETURN` tokens are revoked when a dispute is opened).
