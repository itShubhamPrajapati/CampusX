# CampusX Phase 5 — Dispute Management & Protected Evidence Guide

## 1. Opening & Freezing Deposits

- Eligible booking states: `ACTIVE` or `RETURN_REQUESTED`.
- Only the booking `renterId` or `ownerId` may open a dispute (`POST /api/v1/bookings/:id/disputes`).
- Up to `MAX_DISPUTE_EVIDENCE_IMAGES` (`3`) JPEG/PNG/WebP images (max `5 MB` each, magic-byte verified) may be uploaded via `multipart/form-data`.
- Inside a single MongoDB transaction:
  1. `Booking` moves to `DISPUTED`.
  2. Any unused `RETURN` handover tokens are marked `REVOKED`.
  3. `Dispute` is created (`OPEN`).
  4. `DepositHold` freezes into `WITHHELD_PENDING_REVIEW` and records `DEPOSIT_DISPUTE_HOLD` in `DepositLedgerEntry`.
- If the transaction fails, uploaded private files are rolled back immediately.

---

## 2. Protected Private Evidence Storage

- Dispute evidence files are **never** stored under public `/uploads`.
- Local dev storage saves files under `server/private_uploads/disputes` (git-ignored).
- Evidence can only be accessed via `GET /api/v1/disputes/:id/evidence/:evidenceId`, protected by `authenticate` and `requireVerifiedStudentOrAdmin`:
  - Allowed: booking `renterId`, `ownerId`, same-college `ADMIN`, or `SUPER_ADMIN`.
  - Denied (`401` / `403`): guests, uninvolved students, and admins from other colleges.

---

## 3. Counter-Party Responses & Admin Settlement

- Both parties can add counter-arguments and up to 3 private evidence images while `OPEN` or `UNDER_REVIEW` (`POST /api/v1/disputes/:id/respond`).
- Admin workflow:
  - `GET /api/v1/admin/disputes` & `GET /api/v1/admin/disputes/:id` (college-scoped for `ADMIN`).
  - `PATCH /api/v1/admin/disputes/:id/review` (`OPEN -> UNDER_REVIEW`).
  - `POST /api/v1/admin/disputes/:id/resolve` (atomic settlement):
    - `FULL_REFUND`: 100% refunded to renter (`REFUNDED`).
    - `PARTIAL_REFUND`: integer split `refundAmountPaise + forfeitedAmountPaise === heldAmountPaise` (`PARTIALLY_REFUNDED`).
    - `NO_REFUND`: 100% forfeited to owner (`FORFEITED`).
    - Marks `Dispute -> RESOLVED` and `Booking -> COMPLETED`, appending exact matching ledger entries.
