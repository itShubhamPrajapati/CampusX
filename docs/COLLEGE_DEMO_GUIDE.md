# CampusX – Live College Viva & Faculty Demonstration Guide (8–12 Minutes)

**Tagline:** *CampusX – Rent. Share. Earn. Connect.*  
**Safety Note:** All accounts, student IDs, listings, and payments used during this demonstration are strictly **fictional demo data**. All payments run in **Razorpay Test Mode** or **CampusX Mock Demo Simulation** — zero real money, bank transfers, or payouts occur.

---

## 1. Pre-Demo Checklist & Required Accounts

Prepare **three separate browser profiles / windows** (e.g., Chrome Normal = Student A / Owner & Provider, Chrome Incognito = Student B / Renter & Buyer, Edge/Second Profile = Campus Admin):

1. **Admin Account (`ADMIN`)**
   - Seeded locally or on staging via `npm --prefix server run seed:demo` (uses `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and `DEMO_COLLEGE_NAME` / `DEMO_COLLEGE_EMAIL_DOMAINS`).
   - Can approve student verifications, inspect overview/analytics charts, resolve disputes, trigger Razorpay Test refunds, moderate reports, and view append-only audit logs.
2. **Student A (Verified Owner + Service Provider)**
   - Register live or pre-register with fictional college email (e.g., `aarav.demo@<college-domain>`).
3. **Student B (Verified Renter + Service Buyer)**
   - Register live during demo (or pre-verify before the viva) using a second fictional college email (e.g., `neha.demo@<college-domain>`).

### Connectivity Modes
- **Primary Mode (Internet + `rzp_test_*` keys):** `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_MODE=test` (opens live Razorpay Standard Test Checkout popup, verifies HMAC + payment capture, reconciles webhooks).
- **Offline / No-Internet Fallback Mode:** Set `PAYMENT_PROVIDER=mock` & `MOCK_PAYMENTS_ENABLED=true` in `server/.env` (or `ALLOW_MOCK_PAYMENTS_IN_STAGING=true` on staging) — renders `"CAMPUSX DEMO PAYMENT SYSTEM – DEMO SIMULATION – NO REAL MONEY WILL BE CHARGED"` with simulated success/fail controls.

---

## 2. Optimized 10-Minute Demonstration Script (23 Steps)

### Minute 0–2: Platform Overview, Auth & Verification (Student B + Admin)
1. **Landing Page (`/`):** Show brand header, college-exclusive positioning, and live API/DB health indicator.
2. **Registration (`/register`):** Register Student B using an approved college email domain (`POST /api/v1/auth/register`). Highlight strict role enforcement (`STUDENT` only) and bcrypt password hashing.
3. **Email OTP Verification (`/verify-email`):** Enter the 6-digit OTP printed in backend console (`MAIL_MODE=console` in local dev) or delivered via SMTP.
4. **Student ID Verification (`/verification-pending`):** Submit fictional student ID, department, and year (`POST /api/v1/users/verification`). Note that Student B **cannot** browse or create bookings/orders yet.
5. **Admin Approval (`/admin`):** In the **Admin window**, approve Student B cleanly (`PATCH /api/v1/admin/verifications/:id/approve`) and refresh Student B to unlock the marketplace.

### Minute 2–5: Peer-to-Peer Rental Marketplace, Conflict Engine & Razorpay Test Checkout (Student A + Student B)
6. **Create & Publish Rental Listing (`/dashboard/listings/new`):** In **Student A window**, create/publish a rental item (e.g., Scientific Calculator / DSLR Kit) with daily/weekly INR pricing, refundable security deposit, and up to 5 images.
7. **Discovery & Filters (`/rentals`):** In **Student B window**, search, filter by category/condition/price, and open listing details.
8. **Calendar & Booking Request (`/rentals/:id`):** Pick future dates (`[startAt, endAt)` in `Asia/Kolkata` converted to UTC), observe instant server price calculation, and submit the booking request (`REQUESTED`).
9. **Owner Acceptance (`/dashboard/booking-requests`):** Student A accepts -> status changes to `ACCEPTED` with temporary checkout hold TTL.
10. **Razorpay Test Mode Checkout (`/dashboard/bookings/:id/checkout`):** Student B starts checkout -> point out `"RAZORPAY TEST MODE – This is a simulated payment. No real money will be charged."` Complete checkout via Razorpay Test UI (e.g. `success@razorpay` test UPI) -> backend verifies HMAC signature + gateway `capture` -> Booking becomes `CONFIRMED` and virtual `DepositHold` + `DepositLedgerEntry` are created atomically! *(In offline fallback: click "Simulate Successful Payment" on MockCheckout.)*

### Minute 5–7: QR Handover, Completion, Chat & Review (Student A + Student B)
11. **QR Pickup (`/dashboard/bookings/:id/handover`):** Student A generates one-time pickup QR token (SHA-256 hashed in DB, TTL 10m); Student B consumes it -> Booking becomes `ACTIVE`.
12. **Real-Time Chat & Notifications (`/dashboard/messages`):** Open the booking's transaction-locked chat conversation between Student A and Student B; send a message and show instant Socket.io delivery + notification bell unread count update.
13. **Return Request & QR Return:** Student B generates return token -> Student A confirms clean return -> Booking moves to `COMPLETED` and full deposit refund is recorded in `DepositLedgerEntry`.
14. **Review Submission (`/dashboard/bookings/:id`):** Student B rates Student A (1–5 stars + comment) and opens Student A's privacy-safe **Public Profile** (`/profile/:userId`) showing aggregated reputation without email/studentId leaks.

### Minute 7–9: Micro-Service Marketplace, Checkout & Private Delivery (Student A + Student B)
15. **Provider Profile & Service Listing (`/profile/services`, `/dashboard/services/new`):** Student A showcases skills/portfolio and publishes a technical service (e.g., PPT/LaTeX Design) with academic integrity policy consent.
16. **Service Discovery & Order Placement (`/services` -> `/services/:id`):** Student B places an order with project requirements -> Student A accepts -> Student B pays via **Razorpay Test Mode** -> order enters `IN_PROGRESS` (highlight **zero** rental security deposit hold).
17. **Private Delivery & Completion (`/dashboard/service-orders/:id/deliver`):** Student A uploads a deliverable (`PDF`/`PNG`), Student B downloads it securely via authenticated endpoint (or requests a revision up to limit), then marks the order `COMPLETED`.

### Minute 9–11: Admin Analytics, Governance, Disputes/Refunds & Audit Trail (Admin)
18. **Admin Analytics (`/admin/analytics`):** Switch date presets (`7d` / `30d` / `90d`), highlight Recharts time-series & category distributions, and point out separated **Mock Demo** vs **Razorpay Test** metrics.
19. **Marketplace Insights & Moderation (`/admin/marketplace`, `/admin/moderation`):** Inspect trending items ranked from actual booking/order counts and review safety report queues.
20. **Transactions, Test Refunds & Audit Logs (`/admin/transactions`, `/admin/audit-logs`):** Inspect payment references (`providerOrderId`, `providerPaymentId`), optionally demonstrate a dispute resolution or partial Razorpay Test refund, show formula-safe CSV export, and open `/admin/audit-logs` showing immutable governance entries.
