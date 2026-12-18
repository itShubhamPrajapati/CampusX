# CampusX – Database Plan (MongoDB / Mongoose)

> **Phase 4 Status:** Authentication/college models (`College`, `User`, `EmailOTP`, `RefreshSession`, `PasswordResetToken`), `RentalItem` (with `bookingLockVersion`), and `Booking` (with `statusHistory`, `priceSnapshot`, `requestFingerprint`, and idempotency partial unique index) are implemented in `server/src/models/`. Payments, deposit ledgers, QR handoffs, services, chat, and reviews remain planned for Phases 5+.

---

## 1. Core Storage Conventions

1. **Money in Integer Paise:** All rates, snapshots, totals, and deposits are stored as integers (`Number.isInteger`). Example: `₹250.00` = `25000`.
2. **UTC Timestamps:** All `createdAt`, `updatedAt`, `startAt`, `endAt`, `holdExpiresAt`, and audit timestamps are stored in UTC (`Date`).
3. **Half-Open Intervals:** Rental bookings use `[startAt, endAt)` aligned to local college midnight (`College.timezone`, default `Asia/Kolkata`) so adjacent bookings do not collide.
4. **Role vs Verification Separation:** `role` (`STUDENT`, `ADMIN`, `SUPER_ADMIN`) is independent from `verificationStatus` and `accountStatus`.
5. **Soft Archiving & Immutable Snapshots:** `RentalItem` soft-archives (`ARCHIVED`) and `Booking` preserves `priceSnapshot` and append-only `statusHistory` without TTL deletion.

---

## 2. Implemented Collections (Phases 2–4)

| Collection | Model File | Key Fields & Indexes |
| :--- | :--- | :--- |
| `colleges` | `server/src/models/College.js` | `name` (unique), `emailDomains[]`, `status`, `timezone` (default `'Asia/Kolkata'`) |
| `users` | `server/src/models/User.js` | `fullName`, `email` (unique), `passwordHash` (`select: false`), `collegeId`, `studentId`, `role`, `verificationStatus`, `accountStatus`, partial unique `{ collegeId: 1, studentId: 1 }` |
| `emailotps`, `refreshsessions`, `passwordresettokens` | `server/src/models/` | Auth OTP, rotating refresh sessions, single-use reset tokens |
| `rentalitems` | `server/src/models/RentalItem.js` | `ownerId`, `collegeId`, `title`, `description`, `category`, `condition`, `images[]`, `pricing { perDayPaise, perWeekPaise }`, `depositPaise`, `minRentalDays`, `maxRentalDays`, `pickupLocation`, `status`, `bookingLockVersion` |
| `bookings` | `server/src/models/Booking.js` | `bookingNumber` (unique), `idempotencyKey`, `requestFingerprint`, `itemId`, `ownerId`, `renterId`, `collegeId`, `startAt`, `endAt`, `startDate`, `endDate`, `timeZone`, `rentalDays`, `priceSnapshot`, `status` (`REQUESTED`/`ACCEPTED`/`REJECTED`/`CANCELLED`/`EXPIRED`), `holdExpiresAt`, `statusHistory[]`; compound indexes `{ itemId: 1, status: 1, startAt: 1, endAt: 1 }`, `{ renterId: 1, createdAt: -1 }`, `{ ownerId: 1, status: 1, createdAt: -1 }`, `{ collegeId: 1, createdAt: -1 }`, `{ status: 1, holdExpiresAt: 1 }`, partial unique `{ renterId: 1, idempotencyKey: 1 }` |

---

## 3. Planned Collections (Future Phases)

| Collection | Purpose | Key Fields & Relationships |
| :--- | :--- | :--- |
| `payments` | Simulated checkout records | `referenceType`, `referenceId`, `payerId`, `amountPaise`, `mode: 'SIMULATED'`, `status` |
| `depositLedgers` | Auditable virtual security deposit trail | `bookingId -> bookings`, `userId -> users`, `action`, `amountPaise`, `actorId`, `note`, `createdAt` |
| `services` & `serviceOrders` | Student micro-service gigs & orders | `providerId`, `buyerId`, `pricePaise`, `revisionsUsed`, `status` |
| `conversations`, `messages`, `notifications`, `reviews`, `reports` | Communication, alerts, ratings & moderation | `participantIds[]`, `conversationId`, `rating`, `status` |

---

## Phase 5 Collections Implemented

| Collection | Purpose | Key Indexes & Invariants |
| --- | --- | --- |
| `payments` | Mock demo checkout records (`MOCK_UPI`, `MOCK_CARD`, etc.) | Unique `providerPaymentId`; partial unique `{ bookingId: 1 }` on `status: 'SUCCEEDED'`; partial unique `{ renterId: 1, idempotencyKey: 1 }` |
| `depositholds` | Virtual refundable deposit balance per confirmed booking | Unique `bookingId`; invariant `refundedAmountPaise + forfeitedAmountPaise <= heldAmountPaise`; optimistic `version` |
| `depositledgerentries` | Append-only financial audit events | Pre-hooks block `update*` and `delete*`; compound `{ bookingId: 1, createdAt: 1, _id: 1 }` |
| `handovertokens` | Single-use pickup & return QR tokens | Unique `tokenHash` (SHA-256, `select: false`); compound `{ bookingId: 1, type: 1, status: 1 }` |
| `disputes` | Post-pickup disputes with private evidence & admin ruling | Unique `bookingId`; compound `{ collegeId: 1, status: 1, createdAt: -1 }` |

---

## Phase 6 Collections Implemented

| Collection | Purpose | Key Indexes & Invariants |
| --- | --- | --- |
| `serviceproviderprofiles` | Student skill & portfolio profiles | Unique `userId`; max 10 skills, max 8 portfolio items; college-scoped |
| `services` | Peer micro-service gigs with fixed INR pricing in paise | Unique `slug`; `{ collegeId: 1, status: 1, createdAt: -1 }`, category/price indexes, text search |
| `serviceorders` | Immutable order snapshots, private files, delivery & revision history | Unique `orderNumber`; partial unique `{ buyerId: 1, idempotencyKey: 1 }`; hold expiry index |
| `payments` (extended) | Supports both `targetType: 'BOOKING'` and `'SERVICE_ORDER'` | Conditional partial unique `{ bookingId: 1 }` and `{ serviceOrderId: 1 }` on `status: 'SUCCEEDED'` + `$type: 'objectId'` |
| `conversations` | Peer chat rooms scoped strictly to a `BOOKING` or `SERVICE_ORDER` in the same college | Partial unique `{ bookingId: 1 }` and `{ serviceOrderId: 1 }` (`$type: 'objectId'`), `{ participants: 1, lastMessageAt: -1 }`, `{ collegeId: 1, lastMessageAt: -1 }` |
| `messages` | Plain-text chat messages (`1..2000` chars) with read receipts (`readAt`, `readById`) | `{ conversationId: 1, createdAt: 1, _id: 1 }`, `{ senderId: 1, createdAt: -1 }`, partial unique `{ conversationId: 1, senderId: 1, clientMessageId: 1 }` |
| `notifications` | Idempotent per-user in-app notifications (`18` lifecycle/chat/review/system types) | `{ recipientId: 1, isRead: 1, createdAt: -1 }`, partial unique `{ recipientId: 1, idempotencyKey: 1 }` |
| `reviews` | Completed-transaction ratings (`1..5`) & comments with moderation visibility flags | `{ revieweeId: 1, isHidden: 1, createdAt: -1 }`, partial unique `{ bookingId: 1, reviewerId: 1 }` and `{ serviceOrderId: 1, reviewerId: 1 }` |
| `reports` | Safety moderation reports (`USER`, `MESSAGE`, `REVIEW`) with snapshots & `auditLog` | `{ collegeId: 1, status: 1, createdAt: -1 }`, partial unique `{ reporterId: 1, targetType: 1, targetId: 1 }` on open/under-review statuses |
| `auditlogs` | Append-only administrative audit trail (`AuditLog.js`) blocking updates/deletes | `{ createdAt: -1 }`, `{ collegeId: 1, createdAt: -1 }`, `{ actorId: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }`, `{ targetType: 1, targetId: 1, createdAt: -1 }` |
| `platformsettings` | Global & per-college announcement banners and global feature availability switches | Partial unique `{ scope: 1 }` (`scope: 'GLOBAL'`) and `{ scope: 1, collegeId: 1 }` (`scope: 'COLLEGE'`, `collegeId: ObjectId`) |

### MongoDB Index Initialization & Verification Procedure
- Run `npm --prefix server run db:init-indexes` (`server/src/scripts/initIndexes.js`) against the target `MONGODB_URI`.
- The script audits all registered Mongoose models (including Phase 7 `Conversation`, `Message`, `Notification`, `Review`, `Report` and Phase 8 `AuditLog`, `PlatformSetting`) via `collection.indexes()`, reports missing indexes and unique mismatches cleanly, and calls `model.createIndexes()` only when no conflicts exist (never `syncIndexes()` or `dropIndex()` automatically).
- On MongoDB Atlas, verify indexes directly in Atlas Data Explorer → **Indexes** tab for each collection (`conversations`, `messages`, `notifications`, `reviews`, `reports`, `auditlogs`, `platformsettings`).

---

## Phase 9 Payment Gateway, Webhook Inbox & Refund Extensions

| Collection | Purpose | Key Indexes & Invariants |
| --- | --- | --- |
| `payments` (extended Phase 9) | Unified ledger supporting `provider: 'MOCK' \| 'RAZORPAY'`, `providerEnvironment: 'MOCK' \| 'TEST'`, order/payment references, authorization/capture timestamps, failure codes, and refund aggregates | Partial unique `{ providerOrderId: 1 }` and `{ providerPaymentId: 1 }` (`$type: 'string'`); partial unique `{ bookingId: 1 }` & `{ serviceOrderId: 1 }` across paid statuses (`SUCCEEDED`, `REFUND_PENDING`, `PARTIALLY_REFUNDED`, `REFUNDED`); integer paise only |
| `razorpaywebhookevents` | Idempotent webhook inbox recording verified `x-razorpay-event-id` deliveries (`RECEIVED`, `PROCESSED`, `IGNORED_UNHANDLED`, `FAILED`) | Unique `{ providerEventId: 1 }`; `{ eventType: 1, receivedAt: -1 }`, `{ providerOrderId: 1 }`, `{ providerPaymentId: 1 }` |
| `refunds` | Auditable Razorpay Test Mode refund records (`DISPUTE_SETTLEMENT`, `BOOKING_CANCELLATION`, `SERVICE_ORDER_CANCELLATION`, `ADMIN_ADJUSTMENT`) | Partial unique `{ providerRefundId: 1 }` and `{ paymentId: 1, idempotencyKey: 1 }`; `{ paymentId: 1, createdAt: -1 }`, `{ collegeId: 1, status: 1, createdAt: -1 }` |

---

## Hybrid E-Commerce Marketplace Extensions

| Collection | Purpose | Key Indexes & Invariants |
| --- | --- | --- |
| `rentalitems` (extended) | Unified single-college catalog supporting `sellerType` (`STUDENT` \| `COLLEGE`), `listingType` (`SALE` \| `RENT` \| `SALE_AND_RENT`), `salePricePaise`, `stockQuantity`, `availableQuantity`, `reservedQuantity`, `soldQuantity`, `moderationStatus` (`DRAFT` \| `PENDING_APPROVAL` \| `APPROVED` \| `REJECTED` \| `SUSPENDED`) | `{ collegeId: 1, listingType: 1, moderationStatus: 1, status: 1, createdAt: -1 }`; `{ collegeId: 1, sellerType: 1, status: 1, availableQuantity: 1 }`; student sales cannot use `NEW` condition; college sales require `NEW` |
| `purchaseorders` | Immutable hybrid product order snapshots, atomic stock reservation expiry (`reservationExpiresAt`), fulfillment status (`PENDING_PAYMENT` → `CONFIRMED` → `PREPARING` → `READY_FOR_PICKUP` → `COMPLETED`, `CANCELLED` / `REFUND_PENDING` / `REFUNDED`) | Unique `orderNumber`; partial unique `{ buyerId: 1, idempotencyKey: 1 }`; `{ collegeId: 1, sellerType: 1, orderStatus: 1, createdAt: -1 }`; `{ orderStatus: 1, reservationExpiresAt: 1 }` |
| `payments`, `refunds`, `bookings`, `reviews`, `conversations`, `colleges`, `platformsettings` | Extended with `targetType: 'PURCHASE'`, `purchaseOrderId`, `sellerType`, `storeName`/`storeDescription`, and `marketplaceSalesEnabled`/`collegeStoreEnabled` toggles | Integer paise only; partial unique `{ purchaseOrderId: 1, reviewerId: 1 }` on `reviews`; partial unique `{ purchaseOrderId: 1 }` on `conversations` |
