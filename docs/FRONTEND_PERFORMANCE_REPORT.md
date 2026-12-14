# CampusX — Frontend Performance Report

**Build Tool:** Vite v6.4.6 (`npm --prefix client run build`)  
**Status:** PASS (Zero Chunk Size Warnings)

---

## 1. Production Bundle Comparison

### Before Refinement (`task-4857` baseline)
- **Main entry bundle (`dist/assets/index-*.js`):** `529.82 kB` (`167.41 kB` gzip) — triggered Rollup `> 500 kB` chunk warning.
- **Total build duration:** `25.65 s` (cold run) / `10.96 s` (warm run).

### After Refinement (`task-5173`)
- **Main entry bundle (`dist/assets/index-*.js`):** `328.20 kB` (`101.83 kB` gzip) — **-38.1% uncompressed / -39.2% gzip reduction**, eliminating the Rollup `> 500 kB` warning cleanly without raising warning thresholds.
- **Vendor Code Splitting (`client/vite.config.js`):**
  - `vendor` (`react`, `react-dom`, `react-router-dom`): `229.93 kB` (`75.55 kB` gzip)
  - `query` (`@tanstack/react-query`, `axios`): `110.11 kB` (`37.52 kB` gzip)
  - `forms` (`react-hook-form`, `@hookform/resolvers`, `zod`): `127.57 kB` (`39.14 kB` gzip)
  - `realtime` (`socket.io-client`): `41.94 kB` (`13.11 kB` gzip)
  - `animations` (`gsap`): `70.90 kB` (`27.95 kB` gzip)
  - `charts` (`recharts`, lazy-loaded exclusively on Admin chart routes): `498.44 kB` (`141.97 kB` gzip)
- **CSS Bundle:** `77.04 kB` (`13.25 kB` gzip), down from `81.42 kB` (`13.89 kB` gzip).
- **Build duration:** `11.11 s`.

---

## 2. Runtime & Rendering Optimizations Implemented

1. **Removed Expensive Canvas Heightmap / RAF Loops on Landing & Dashboard:** Replaced `<GlassIcons>` and `<StarBorder>` in `Home.jsx` and `Dashboard.jsx` with pure CSS/Lucide monochrome components, eliminating synchronous 2D `<canvas>` texture generation on initial mount.
2. **Removed Per-Card `backdrop-blur-md` Overhead:** Restricted `backdrop-blur-md` strictly to sticky headers, popovers, drawers, and dialogs while converting scrolling product/dashboard cards (`Card.jsx`, `RentalCard.jsx`, `ServiceCard.jsx`, `RentalDetail.jsx`, `Dashboard.jsx`) to solid `bg-surface` surfaces.
3. **Lightweight Sticky Header Chrome:** Replaced resize-observing `<GlassSurface>` wrappers inside `DashboardLayout` and `AdminLayout` headers and Auth cards (`Login`, `Register`, `VerifyEmail`, `ForgotPassword`, `ResetPassword`) with pure CSS `.cx-glass` layers.
4. **Preserved Route-Level Lazy Loading & Image Loading Hints:** Retained lazy route splitting across 34 non-entry routes (`router.jsx`) and `loading="lazy" decoding="async"` on marketplace card thumbnails.
5. **Remaining Notes:** `esm-*.js` (`375.18 kB`, QR scanner library `html5-qrcode`) remains isolated strictly to the lazy-loaded `/dashboard/bookings/:id/handover` route (`BookingHandover`), so public/landing/marketplace visitors never download it.
