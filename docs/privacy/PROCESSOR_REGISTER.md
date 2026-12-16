# CampusX Third-Party Processor (Vendor) Register

**Project:** CampusX ("Rent. Share. Earn. Connect.")  
**Audit Date:** 2026-12-16  
**Honesty Guarantee:** No external vendor is marked "DPDP Compliant" without verified contractual DPA / security evidence. Newly inventoried processors default to `PENDING_LEGAL_REVIEW` until signed Data Processing Agreements (DPAs) and cross-border terms are confirmed by legal counsel.

---

## 1. Registered Data Processors & Sub-Processors

| Vendor Key | Processor | Category | Personal Data Categories Shared | Processing Purpose | Access Level | Hosting / Transfer Notes | Retention & Deletion Responsibility | Incident Contact / Channel | Review Status |
|---|---|---|---|---|---|---|---|---|---|
| `mongodb_atlas` | MongoDB Atlas | Primary Cloud Database | All CampusX collections (`User`, `Booking`, `Payment`, `ServiceOrder`, `Conversation`, `Dispute`, `AuditLog`, privacy records) | Managed MongoDB storage, atomic transactions & backups | Infrastructure / encrypted cluster (`MONGODB_URI`) | Cluster region configured in Atlas (verify India `ap-south-1` vs non-India region; check Chapter IV Sec 17 restrictions) | Live erasure via CampusX Retention Engine; snapshot expiry per Atlas tier | Atlas Support Portal / Security | `PENDING_LEGAL_REVIEW` |
| `render` | Render | Web & Static Hosting | In-transit HTTP API payloads, JWT/session traffic, redacted stdout logs | Host Node.js API & React SPA | Runtime memory & ephemeral stdout logs | Configured Render region (US/EU/SG); cross-border transfer applies outside India | Ephemeral logs rotate short-term; DB persisted in Atlas | Render Trust / Security Portal | `PENDING_LEGAL_REVIEW` |
| `cloudinary` | Cloudinary | Public Image CDN | Intentional public listing/portfolio images (`RentalItem`, `Service`, `ServiceProviderProfile`) ONLY | Image optimization, storage & public CDN delivery | Public URL (`secure_url`) for public images only | Global CDN; **prohibited for private dispute evidence or student IDs** | Deleted programmatically via `destroy` API on listing/erasure + `VendorDeletionTask` | Cloudinary Support / Security | `PENDING_LEGAL_REVIEW` |
| `aws_s3_r2` | AWS S3 / Cloudflare R2 *(if enabled)* | Private Object Storage | Private dispute evidence images & service order attachments (`private/disputes/*`, `private/service_orders/*`) | Encrypted private attachment storage with 30–300s presigned URLs | Private bucket (`PRIVATE_STORAGE_PROVIDER=s3`) | Configured bucket region | Deleted programmatically via `DeleteObjectCommand` + `VendorDeletionTask` | Cloud Provider Security Portal | `PENDING_LEGAL_REVIEW` |
| `razorpay` | Razorpay (TEST MODE ONLY) | Payment Gateway | Checkout order amount (`INR`), `orderReceipt`, `paymentId`, `bookingId`/`serviceOrderId`, `collegeId` | Standard Test Mode checkout simulation, status reconciliation, webhook verification | Server API keys (`rzp_test_*`) + Checkout JS | India-headquartered processor; **Test Mode only — zero live money settlement** | Gateway order/payment records retained per Razorpay statutory rules; CampusX maps deletion notes via `VendorDeletionTask` | Razorpay Grievance / Security | `PENDING_LEGAL_REVIEW` |
| `smtp_mail` | Configured SMTP Provider (`MAIL_MODE=smtp`) | Email Delivery | Recipient `email`, `fullName`, 6-digit OTPs, password reset links, account/erasure notices | Deliver verification, security & privacy notices | SMTP relay (`SMTP_HOST`) | Depends on chosen SMTP provider (verify DPA & TLS enforcement) | Provider relay logs expire per provider policy; zero CampusX attachments sent | SMTP Provider Support | `PENDING_LEGAL_REVIEW` |

---

## 2. Negative Assertions (Verified Absent)

- **Zero Behavioral Analytics / Ad-Tech SDKs:** CampusX uses zero Google Analytics, Mixpanel, PostHog, Meta Pixel, Hotjar, or third-party error-tracking SDKs sending PII to ad/analytics networks.
- **Zero External SMS OTP Vendors:** All verification OTPs are generated locally via `crypto.randomInt` and sent via CampusX email (`mail.service.js`).
- **Private Storage Guard:** `storage.service.js` blocks uploading private dispute evidence or service-order deliverables to Cloudinary.
