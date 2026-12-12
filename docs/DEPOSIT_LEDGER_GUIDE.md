# CampusX Phase 5 — Virtual Security Deposit Ledger Guide

## 1. Data Model Design

The CampusX security deposit system uses two complementary collections stored in integer **paise**:

1. **`DepositHold`** (one unique record per `bookingId`):
   - `heldAmountPaise`: initial deposit snapshot (from `payment.depositAmountPaise`).
   - `refundedAmountPaise`: cumulative paise refunded to renter.
   - `forfeitedAmountPaise`: cumulative paise awarded/forfeited to owner.
   - Invariant enforced before validation: `refundedAmountPaise + forfeitedAmountPaise <= heldAmountPaise`.
   - States: `NOT_REQUIRED`, `HELD`, `WITHHELD_PENDING_REVIEW`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FORFEITED`.
2. **`DepositLedgerEntry`** (strictly **append-only** audit trail):
   - Pre-hooks reject `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, and `findOneAndDelete`.
   - Event types: `DEPOSIT_NOT_REQUIRED`, `DEPOSIT_HELD`, `DEPOSIT_DISPUTE_HOLD`, `DEPOSIT_FULL_REFUND`, `DEPOSIT_PARTIAL_REFUND`, `DEPOSIT_FORFEIT_TO_OWNER`.
   - Every entry snapshots post-event running balances (`heldBalanceAfterPaise`, `refundedTotalAfterPaise`, `forfeitedTotalAfterPaise`) and an actor + timestamp.

---

## 2. Lifecycle Transitions

| Trigger | `DepositHold.status` | `DepositLedgerEntry` Event |
| --- | --- | --- |
| Mock payment succeeds (₹0 deposit) | `NOT_REQUIRED` | `DEPOSIT_NOT_REQUIRED` |
| Mock payment succeeds (>₹0 deposit) | `HELD` | `DEPOSIT_HELD` |
| Clean QR Return confirmed by owner | `REFUNDED` | `DEPOSIT_FULL_REFUND` |
| Dispute opened (`ACTIVE`/`RETURN_REQUESTED`) | `WITHHELD_PENDING_REVIEW` | `DEPOSIT_DISPUTE_HOLD` |
| Admin resolve: `FULL_REFUND` | `REFUNDED` | `DEPOSIT_FULL_REFUND` |
| Admin resolve: `PARTIAL_REFUND` | `PARTIALLY_REFUNDED` | `DEPOSIT_PARTIAL_REFUND` + `DEPOSIT_FORFEIT_TO_OWNER` |
| Admin resolve: `NO_REFUND` | `FORFEITED` | `DEPOSIT_FORFEIT_TO_OWNER` |

---

## 3. Endpoints

- `GET /api/v1/deposits/my` — Verified student's deposit holds (`role=all|renter|owner`, `status`, paginated).
- `GET /api/v1/deposits/:bookingId` — Booking renter, owner, or college-scoped admin.
- `GET /api/v1/deposits/:bookingId/ledger` — Chronological immutable ledger entries for `:bookingId`.
