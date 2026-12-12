# CampusX – Project Rules & Master Engineering Standards

**Brand:** CampusX – *Rent. Share. Earn. Connect.*  
**Project Type:** BSc Computer Science College Project (Live Faculty Demonstration Ready)

---

## 1. Core Product Modules

1. Student registration and login
2. College email verification and student approval
3. Student profiles and dashboards
4. Peer-to-peer rental item marketplace
5. Rental listing creation and management
6. Date-range availability and booking conflict engine
7. Owner booking approval and renter booking management
8. Simulated payments and virtual security deposit ledger
9. QR-based rental pickup and return confirmation
10. Student micro-service marketplace
11. Service orders, delivery and revision management
12. Real-time chat and notifications
13. Ratings, reviews and reporting
14. Admin dashboard and moderation
15. Analytics and transaction history

---

## 2. Technology Stack

### Frontend (`client/`)
- React with Vite (JavaScript ES Modules, **not** TypeScript)
- Tailwind CSS
- React Router
- Axios
- TanStack Query
- React Hook Form
- Zod
- Socket.io Client (in the communication phase)
- Recharts (for analytics)
- Lucide React & React Hot Toast

### Backend (`server/`)
- Node.js + Express.js (ES Modules)
- MongoDB + Mongoose
- JWT & bcrypt
- Zod
- Nodemailer
- Cloudinary
- Socket.io
- Helmet, CORS, Express Rate Limiting, Cookie Parser

### Testing & Package Management
- Vitest, Supertest, React Testing Library
- `npm` as the sole package manager

---

## 3. Architecture Rules

1. **Modular Monolith**: Keep `client/` and `server/` in separate directories.
2. **Backend Domain Separation**: Organize `server/src/modules/` by business domain (`routes`, `controller`, `service`, `validation`, `model`).
3. **Business Logic Placement**: Business logic must live in backend service layers—never inside route handlers or React components.
4. **Frontend Separation**: Keep reusable components (`components/common`, `components/ui`, `components/layout`) separate from page components (`pages/`) and layouts (`layouts/`).
5. **Centralized Error Handling**: Use `ApiError`, `notFound`, and `errorHandler` middleware.
6. **Consistent JSON Response Format**: Follow [API_CONVENTIONS.md](./API_CONVENTIONS.md) across all endpoints.
7. **Simplicity & Maintainability**: Do not duplicate business logic or overengineer simple functionality.

---

## 4. Business & Database Rules

1. One verified student account can operate as a renter, item owner, service buyer, and service provider.
2. `ADMIN` and `SUPER_ADMIN` are separate privileged account roles.
3. College verification status must be stored separately from user role.
4. Do not assume all Indian colleges use `.edu` email addresses—use an approved college email-domain allowlist.
5. Store all monetary amounts as **integer paise** (never floating-point currency values).
6. Store timestamps in **UTC** and display them in **`Asia/Kolkata`**.
7. Use a consistent **half-open booking interval** `[startAt, endAt)`.
8. Prevent overlapping confirmed or active rental bookings.
9. Implement atomic booking reservation logic in the booking phase.
10. Preserve historical booking price snapshots.
11. A service provider cannot purchase their own service.
12. Only verified, authorized parties can perform booking and order actions.
13. Important status changes must be validated on the backend.
14. Maintain an auditable history for deposit and dispute actions.

---

## 5. Financial System Restrictions

- Academic demonstration application only.
- Implement a **simulated checkout and virtual deposit ledger only**.
- Do **not** claim real escrow, actual bank transfers, or genuine money holding.
- Do **not** collect real card numbers, bank passwords, or UPI PINs.
- Clearly label all demo transactions as **simulated** (both `MOCK DEMO` and `RAZORPAY TEST` modes must remain clearly identified as simulated test workflows with zero live settlements or payouts).
- Never enable `RAZORPAY_MODE=test` when `APP_ENV=production` (or when `NODE_ENV=production` without explicit `APP_ENV=staging`), never store or expose `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` to frontend code, and never silently fall back from a failed Razorpay gateway request to `MOCK`.

---

## 6. Security & Privacy Requirements

- Hash passwords with `bcrypt`.
- Never return passwords, OTP hashes, or refresh tokens in normal API responses.
- Keep secrets in environment variables; never commit `.env` files.
- Validate all incoming requests on the server using Zod.
- Protect private endpoints with authentication middleware and privileged endpoints with role middleware.
- Verify resource ownership before modification.
- Apply rate limiting to sensitive endpoints.
- Protect chat rooms and file uploads; restrict file sizes and MIME types.
- Chat messages in `Conversation` / `Message` are restricted exclusively to verified participants of an existing same-college `BOOKING` or `SERVICE_ORDER` (`1..2000` char plain text only; never render raw HTML).
- Reviews (`Review`) are allowed only on `COMPLETED` rentals or service orders once per participant direction (`rating: 1..5`, `comment <= 500` chars); reputation stats (`averageRating`, `totalReviews`, completed counts) are aggregated server-side from non-hidden records.
- Moderation (`Report`) is strictly college-scoped for `ADMIN` and global for `SUPER_ADMIN`, preserves immutable `auditLog` trails, and never alters financial payment or deposit ledger records.
- Administrative governance actions, verification decisions, listing/service moderations, CSV exports, and settings updates must append to `AuditLog`; CSV exports must escape spreadsheet formulas (`=`, `+`, `-`, `@`, `\t`, `\r`) and exclude private emails, student IDs, password hashes, and private files.
- Analytics must strictly label simulated payment/deposit aggregates as demo ledger values and compute metrics via server-side MongoDB aggregations without exposing private student records.
- Use fictional demo student data; never expose private uploaded student documents publicly.

---

## 7. Design & UI Requirements

- **Primary color:** Indigo / Deep Blue (`#4338CA` / `#4F46E5`)
- **Secondary:** White and light neutral backgrounds (`#F8FAFC`, `#FFFFFF`)
- **Semantic colors:** Success Green, Warning Amber, Error Red
- Rounded cards, clean typography, clear navigation, responsive across Desktop, Tablet, and Mobile.
- All rendered buttons, links, and forms must have real functionality—no dead controls.

---

## 8. Development Workflow

- Work strictly phase-by-phase.
- Before modifying existing code: inspect repository, read `README.md`, `docs/PROJECT_RULES.md`, and `docs/IMPLEMENTATION_LOG.md`.
- After each phase: run tests, lint, and production build; update documentation and `IMPLEMENTATION_LOG.md`.

