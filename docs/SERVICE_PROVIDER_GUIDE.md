# CampusX Phase 6 — Service Provider Profiles & Portfolio Guide

## 1. Student Role Unification

Every verified, active student (`role: 'STUDENT'`, `verificationStatus: 'VERIFIED'`) can simultaneously act as a rental owner, renter, service provider, and service buyer.

---

## 2. `ServiceProviderProfile` Schema & Constraints

- One unique profile per student (`userId` unique index), automatically scoped to the student's `collegeId`.
- `headline`: 5–100 characters.
- `bio`: optional, up to 1000 characters.
- `skills`: up to 10 deduplicated skills (each <= 40 characters).
- `portfolio`: up to 8 showcase entries (`title`, `description`, `imageUrl`, `publicId`, `storageProvider`), uploaded strictly via `storageService` (`JPEG`/`PNG`/`WebP`, magic-byte verified, up to 5 MB). Arbitrary external image URLs are not accepted.
- **Privacy Guarantee:** Public profiles never expose `email`, `studentId`, or verification documents. Cross-college reads return `403 COLLEGE_SCOPE_DENIED`.

---

## 3. API Endpoints & Frontend Workspace

- `GET /api/v1/service-profiles/me`
- `POST /api/v1/service-profiles`
- `PATCH /api/v1/service-profiles/me`
- `POST /api/v1/service-profiles/me/portfolio` (multipart `image`, `title`, `description`)
- `DELETE /api/v1/service-profiles/me/portfolio/:itemId`
- `GET /api/v1/service-profiles/:userId`
- **Frontend Page:** `/profile/services` ([ServiceProviderProfile.jsx](file:///c:/Users/praja/OneDrive/Desktop/CampusX/client/src/pages/ServiceProviderProfile.jsx))
