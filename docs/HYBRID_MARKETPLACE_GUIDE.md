# CampusX Hybrid E-Commerce Marketplace Guide

**Tagline:** *Rent. Buy. Sell. Share. Earn. Connect.*

## 1. Student Buy & Sell Guide
- **Sell or Rent Used Gear (`/sell`):**
  1. Verified students create a draft listing choosing category, used condition (`LIKE_NEW`, `GOOD`, `FAIR` — students cannot list `NEW`), and listing mode (`SALE`, `RENT`, or `SALE_AND_RENT`).
  2. Set integer INR prices (`salePricePaise` and/or daily/weekly rental rates + virtual refundable security deposit), stock quantity, and campus pickup point, then declare genuine ownership.
  3. Upload 1–5 real photos and submit for Campus Admin approval (`PENDING_APPROVAL`).
  4. Track `PENDING_APPROVAL`, `APPROVED`, `REJECTED` (with moderator feedback), or `SUSPENDED` status in **My Marketplace** (`/dashboard/marketplace`).
- **Buy Used & New (`/buy`, `/college-store`, `/products/:id`):**
  - Filter independently by seller type (`Student Seller` vs `Official College Store`), condition, category, in-stock status, and sale price range.
  - Self-purchase is blocked server-side (`400 SELF_PURCHASE_NOT_ALLOWED`).
  - Placing an order (`POST /api/v1/purchase-orders` with `Idempotency-Key`) atomically reserves stock for 30 minutes (`PENDING_PAYMENT`) until checkout confirmation or automatic release.

## 2. Official College Store Guide (Admins)
- Accessed via `/admin/college-store` (`ADMIN` / `SUPER_ADMIN` only, strictly scoped to the assigned college).
- Admins manage `COLLEGE` inventory (`NEW` official sale products and authorized institutional equipment rentals).
- Public APIs mask individual Admin identity as the college's Official Store (`College.storeName`), recording `createdBy` strictly in internal audit logs.
- Admins advance store orders through `CONFIRMED -> PREPARING -> READY_FOR_PICKUP -> COMPLETED`, cancel/refund store orders cleanly, and accept/reject/issue pickup QR tokens for Official College Store rentals.

## 3. Listing Moderation & Prohibited Items Policy
- Student listings go live only after `moderationStatus: 'APPROVED'` (`status: 'ACTIVE'`).
- Prohibited keywords/categories — firearms/weapons, fireworks/explosives, hazardous chemicals/toxins, drugs/nicotine/vapes, alcohol, and counterfeit/stolen items — are blocked server-side across titles, descriptions, brands, and subcategories (`400 PROHIBITED_ITEM_REJECTED`).
- Admins moderate listings at `/admin/listings` (`PATCH /api/v1/admin/rentals/:id/moderation`) with mandatory audit reasons for rejections and suspensions.

## 4. Payments, Refunds & Reporting Policy (Test Mode Only)
- **Strict Test Mode Boundary:** CampusX runs with `RAZORPAY_MODE=test` (or offline `MOCK` simulation in dev/test). Zero live payments, real bank debits, card PAN/CVV storage, bank account collection, or automated payouts exist.
- Razorpay `authorized` captures wait until gateway `captured` verification before confirming `PurchaseOrder` or finalizing `reservedQuantity -> soldQuantity`.
- Unpaid order cancellations and expired reservation holds automatically restore `availableQuantity` cleanly inside MongoDB transactions.
- Paid Razorpay Test Mode cancellations issue idempotent gateway refunds (`Refund` ledger) and restore inventory upon confirmation.
- Gross sales metrics displayed on Admin consoles carry explicit **Test Mode / Simulated reporting** disclaimers and are never represented as real net payouts.

## 5. Staging Verification Checklist
- Run `npm --prefix server run db:init-indexes` before enabling hybrid marketplace traffic on a new MongoDB Atlas staging database.
- Confirm `RAZORPAY_MODE=test` and webhook registration on `/api/v1/payments/webhooks/razorpay`.
- Verify `/buy`, `/rentals`, `/college-store`, `/sell`, `/dashboard/marketplace`, and `/admin/college-store` against a verified student account and a college-scoped admin account.
