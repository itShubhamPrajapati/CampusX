# CampusX Phase 6 — Student Micro-Service Marketplace Guide

## 1. Overview & College-Exclusive Isolation

CampusX Skills enables verified students inside the same active college (`collegeId` derived exclusively from the authenticated `req.user`) to offer and commission legitimate academic-friendly micro-services without creating separate provider/buyer account types.

- **Prices:** Stored in integer **paise** (`pricing.fixedPricePaise`), formatted cleanly as INR in UI (`₹50`–`₹50,000`, backend capped by `SERVICE_MAX_PRICE_PAISE=5000000`).
- **Academic Integrity Gate:** Creation requires `policyAccepted: true`. Exam cheating, completing graded assignments on someone else's behalf, plagiarism, impersonation, and unauthorized copyrighted content are prohibited.

---

## 2. Controlled Service Categories (`11` Enum Keys)

- `DESIGNING` — Graphic & Poster Design
- `VIDEO_EDITING` — Video Editing & Reels
- `PHOTOGRAPHY` — Campus Photography
- `DOCUMENT_FORMATTING` — Document Formatting
- `PRESENTATION_DESIGN` — PPT & Pitch Deck Design
- `WEB_DEVELOPMENT` — Web Development Help
- `UI_UX_DESIGN` — UI/UX Design & Wireframes
- `PROGRAMMING_TUTORING` — 1-on-1 Programming Tutoring
- `TECHNICAL_SUPPORT` — Technical Setup & Support
- `RESUME_PORTFOLIO` — Resume & Portfolio Review
- `OTHER` — Other Campus Skills

---

## 3. Search, Filtering & Lifecycle Endpoints

- `POST /api/v1/services` — Create a `DRAFT` service (verified student).
- `GET /api/v1/services` — Search & filter `ACTIVE` same-college listings (`search`, `category`, `minPrice`, `maxPrice`, `minDeliveryDays`, `maxDeliveryDays`, `sort=newest|price_asc|price_desc|delivery_fast`, `page`, `limit <= 50`).
- `GET /api/v1/services/:id` — Service detail, safe provider profile, and other active listings by the same provider.
- `GET /api/v1/services/my-listings` — Provider's listings across `DRAFT`, `ACTIVE`, `PAUSED`, `ARCHIVED` with live `incomingOrderCount`.
- `POST /api/v1/services/:id/images` & `DELETE /api/v1/services/:id/images/:imageId` — Upload/delete showcase media (`uploads/services/`, auto-pauses active services if all images are removed).
- `PATCH /api/v1/services/:id/publish` — Publishes `DRAFT -> ACTIVE` (requires thumbnail & accepted policy).
- `PATCH /api/v1/services/:id/status` — Toggle `ACTIVE <-> PAUSED`.
- `DELETE /api/v1/services/:id` — Soft archive (`ARCHIVED`; historical `ServiceOrder` records remain intact).
