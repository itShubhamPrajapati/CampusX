# CampusX Phase 6 — Service Order Lifecycle, Delivery, Revisions & Expiry Guide

## 1. State Machine Transitions

```text
REQUESTED -> ACCEPTED -> PAYMENT_PENDING -> IN_PROGRESS -> SUBMITTED -> COMPLETED
   |            |              |                              |
   +-> REJECTED +-> CANCELLED  +-> ACCEPTED (on payment fail) +-> REVISION_REQUESTED -> SUBMITTED
   +-> CANCELLED               +-> EXPIRED                    (up to revisionsAllowed)
   +-> EXPIRED
```

- All status changes are guarded by `serviceOrderTransitions.js` and atomic conditional MongoDB updates.
- Immutable `priceSnapshot`, `deliveryDaysSnapshot`, and `revisionsAllowedSnapshot` prevent historical order tampering when service prices change later.

---

## 2. Private File Storage & Access Authorization

- **Reference files (`createOrder`) & Deliverables (`deliverOrder`):** Saved under `server/private_uploads/service_orders` (never inside public `/uploads`).
- Allowed formats: `PDF`, `DOCX`, `PPTX`, `XLSX`, `PNG`, `JPG`, `JPEG`, `WEBP` (max `5` files per upload, `20 MB` each), verified via extension, MIME, and magic-byte headers (`%PDF-`, PKZIP header for OpenXML, image magic bytes). `.exe`, `.dll`, scripts, HTML, and SVG are rejected.
- Authorized download (`GET /api/v1/service-orders/:id/files/:fileId`): allowed ONLY for `buyerId`, `providerId`, same-college `ADMIN`, or `SUPER_ADMIN` with `Content-Disposition: attachment` and `Cache-Control: private, no-store`.
- **Deployment Note:** Local private disk storage is for development/evaluation only; production deployments must attach an authenticated private object store.

---

## 3. Revision Limits, Completion & Expiry Scheduler

- **Revisions (`POST /api/v1/service-orders/:id/revision`):** Buyer-only when `status === 'SUBMITTED'`. Atomically increments `revisionCount` only if `revisionCount < revisionsAllowedSnapshot` (always rejected if `revisionsAllowedSnapshot === 0`). All prior submissions remain preserved in `deliveryHistory`.
- **Completion (`POST /api/v1/service-orders/:id/complete`):** Buyer-only when `SUBMITTED`. Providers cannot self-complete orders.
- **Unpaid Cancellations:** Allowed before simulated payment (`REQUESTED`, `ACCEPTED`, `PAYMENT_PENDING`). Post-payment orders (`IN_PROGRESS`, `SUBMITTED`, `REVISION_REQUESTED`, `COMPLETED`) reject unpaid cancellation (`409 CANNOT_CANCEL_PAID_ORDER`).
- **Automated Expiry:** `server/src/jobs/expireServiceOrders.job.js` runs every minute (`expireStaleServiceOrders`), expiring stale `REQUESTED`, `ACCEPTED`, and `PAYMENT_PENDING` holds (using `SERVICE_ORDER_REQUEST_TTL_HOURS` and `SERVICE_ORDER_PAYMENT_TTL_HOURS`) and marking associated `INITIATED` payments as `EXPIRED`.

---

## 4. Faculty Demonstration Walkthrough

1. **Provider (`Student A`):** Set up `/profile/services`, upload portfolio image, create & publish `PPT Designing` at `₹200`, `2 days`, `2 revisions` via `/dashboard/services/new`.
2. **Buyer (`Student B`):** Browse `/services`, search `PPT Designing`, click `Order Now`, submit requirements.
3. **Provider:** Open `/dashboard/service-requests` and accept.
4. **Buyer:** Open `/dashboard/service-orders/:id/checkout`, click `Start Demo Checkout`, simulate successful payment (`SERVICE ORDER PAYMENT SIMULATED — NO REAL MONEY WAS CHARGED`).
5. **Provider:** Upload a PDF/PPTX deliverable on `/dashboard/service-orders/:id/deliver`.
6. **Buyer:** Download deliverable, request `1` revision -> provider uploads version #2 -> buyer clicks `Approve & Complete Order` (`COMPLETED`).
