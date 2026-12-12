# CampusX – Rental Marketplace Guide (Phase 3)

This guide documents the Phase 3 peer-to-peer rental listing, image storage, search/filtering, and college-isolated discovery implementation.

---

## 1. RentalItem Schema (`server/src/models/RentalItem.js`)

| Field | Type | Rules & Purpose |
| :--- | :--- | :--- |
| `ownerId` | `ObjectId (User)` | Server-assigned from authenticated `req.user.id` |
| `collegeId` | `ObjectId (College)` | Server-assigned from `req.user.collegeId` (never trusted from client) |
| `title` | `String` | Required, 5–100 chars |
| `description` | `String` | Required, 20–2000 chars |
| `category` | `String` | Enum: `ACADEMIC`, `LABORATORY`, `ENGINEERING`, `PHOTOGRAPHY`, `ELECTRONICS`, `SPORTS`, `OTHER` |
| `brand` | `String` | Optional, max 80 chars |
| `condition` | `String` | Enum: `NEW`, `LIKE_NEW`, `GOOD`, `FAIR` |
| `images` | `Array` | Up to 5 objects (`url`, `publicId`, `storageProvider`, `alt`) |
| `pricing.perDayPaise` | `Number` | Required positive integer paise (`₹50` = `5000`) |
| `pricing.perWeekPaise` | `Number \| null` | Optional positive integer paise |
| `depositPaise` | `Number` | Required non-negative integer paise (`>= 0`) |
| `minRentalDays` | `Number` | Integer 1–30 (default `1`) |
| `maxRentalDays` | `Number` | Integer `>= minRentalDays`, max `30` |
| `pickupLocation` | `String` | Required, 3–100 chars (college-approved public point) |
| `pickupInstructions` | `String` | Optional, max 300 chars |
| `status` | `String` | Enum: `DRAFT`, `ACTIVE`, `PAUSED`, `ARCHIVED` |

---

## 2. Listing Status Lifecycle

- **`DRAFT`**: Initial state upon `POST /api/v1/rentals`. Hidden from marketplace.
- **`ACTIVE`**: Visible in college marketplace (`PATCH /api/v1/rentals/:id/publish` requires at least 1 uploaded image).
- **`PAUSED`**: Temporarily hidden by owner (`PATCH /api/v1/rentals/:id/status`) or automatically paused if the owner deletes all images from an `ACTIVE` listing. Can be resumed to `ACTIVE`.
- **`ARCHIVED`**: Soft-deleted (`DELETE /api/v1/rentals/:id`). Preserved for audit/future bookings; cannot be edited or resumed in Phase 3.

---

## 3. Price Representation (Integer Paise)

- All backend prices and query filters (`minPrice`, `maxPrice`) use **integer paise** (`₹50.00` → `5000`).
- Frontend forms accept Indian Rupees (up to 2 decimal places) and convert to integer paise (`Math.round(rupees * 100)`) before submitting to the API.

---

## 4. Image Upload Architecture (`server/src/services/storage/`)

- **Multipart Handling:** `server/src/middleware/upload.js` uses `multer.memoryStorage()` with a 5 MB per-file limit (`MAX_IMAGE_SIZE_MB`) and max 5 files per request.
- **Format & Magic-Byte Validation:** Only JPEG, PNG, and WebP are accepted. `detectImageFormat()` verifies actual file headers (magic bytes) so SVGs or disguised files are rejected (`400 INVALID_IMAGE_CONTENT`).
- **Atomic Multi-File Rollback:** If uploading image #2 fails in a batch, image #1 is rolled back automatically.
- **Providers:**
  - **Local Storage (`IMAGE_STORAGE_PROVIDER=local`):** Development/demo only. Writes random UUID filenames to ignored `server/uploads/rentals/` and serves them via `/uploads`. Rejected in `NODE_ENV=production`.
  - **Cloudinary (`IMAGE_STORAGE_PROVIDER=cloudinary`):** Required in production. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `server/.env`. Never expose `CLOUDINARY_API_SECRET` to the frontend.

---

## 5. API Endpoints (`/api/v1/rentals`)

All `/api/v1/rentals` routes require `authenticate` + `requireVerifiedStudent`.

- `POST /api/v1/rentals` — Create a `DRAFT` listing
- `GET /api/v1/rentals` — Search, filter (`category`, `condition`, `minPrice`, `maxPrice`), sort (`newest`, `price_asc`, `price_desc`), paginate active listings scoped to `req.user.collegeId`
- `GET /api/v1/rentals/my-listings` — List authenticated student's own listings across all statuses
- `GET /api/v1/rentals/:id` — Get listing details + safe owner summary + up to 4 related same-college items
- `PATCH /api/v1/rentals/:id` — Owner-only update (immutable fields & `ARCHIVED` listings blocked)
- `POST /api/v1/rentals/:id/images` — Owner-only upload up to 5 total images
- `DELETE /api/v1/rentals/:id/images/:imageId` — Owner-only image deletion (auto-pauses `ACTIVE` listing if 0 images remain)
- `PATCH /api/v1/rentals/:id/publish` — Publish `DRAFT` -> `ACTIVE`
- `PATCH /api/v1/rentals/:id/status` — Toggle `ACTIVE <-> PAUSED`
- `DELETE /api/v1/rentals/:id` — Soft archive listing

---

## 6. College Isolation & Ownership Enforcement

- Every marketplace query filters by `collegeId: req.user.collegeId`.
- Cross-college `GET /api/v1/rentals/:id` requests return `403 COLLEGE_ACCESS_DENIED`.
- Every update, upload, image delete, publish, status toggle, and archive verifies `item.ownerId === req.user.id`.
- Public responses expose only `fullName`, `profileImage`, `department`, and `academicYear`—never owner email, passwordHash, or private verification fields.

---

## 7. Demo Walkthrough (Create, Search, Edit & Archive)

1. Sign in as a verified student (`verificationStatus: VERIFIED`) and open `/dashboard/listings/new`.
2. Fill Basic Details, Condition, Rupee Pricing (`₹50/day`, `₹250/week`, `₹500` deposit), attach 1–5 JPEG/PNG/WebP photos, and set a campus pickup location.
3. Click **Create Draft & Continue**, review the draft preview, and click **Publish Listing Now**.
4. Visit `/rentals` to test debounced search, category/condition/price filters, sorting, and pagination.
5. Visit `/dashboard/listings` to edit, pause, resume, or archive (with confirmation).
