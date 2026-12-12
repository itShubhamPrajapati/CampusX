# CampusX – Razorpay Test Mode Integration Guide (Phase 9)

**Disclaimer:** This guide covers **Razorpay TEST MODE ONLY** (`RAZORPAY_MODE=test`) for academic demonstration. **No real money is charged, settled, or transferred.** Live Mode (`rzp_live_*`) and real bank/escrow payouts are strictly disabled in Phase 9.

---

## 1. Manual Razorpay Test Mode Setup Guide (Step-by-Step)

1. **Create / Sign In to Razorpay Account**
   - Log into the Razorpay Dashboard using your developer/sandbox account.
2. **Switch to Test Mode**
   - In the Razorpay Dashboard top navigation toggle, ensure **Test Mode** is selected (not Live Mode).
3. **Generate Test API Keys**
   - Navigate to **Account & Settings -> API Keys** (in Test Mode).
   - Click **Generate Test Key**.
   - Copy the **Key ID** (must begin with `rzp_test_`) and the **Key Secret**.
4. **Configure Local Environment Variables (`server/.env`)**
   - Copy/update your local ignored `server/.env` (never commit secrets):
     ```env
     PAYMENT_PROVIDER=razorpay
     RAZORPAY_MODE=test
     RAZORPAY_CURRENCY=INR
     RAZORPAY_KEY_ID=rzp_test_your_key_here
     RAZORPAY_KEY_SECRET=your_test_key_secret_here
     RAZORPAY_WEBHOOK_SECRET=your_webhook_secret_here
     ```
   - Notice: CampusX blocks server startup if `PAYMENT_PROVIDER=razorpay` is missing any of those credentials, if a non-`rzp_test_` key is passed, or if `RAZORPAY_MODE=test` is set alongside `APP_ENV=production` (for hosted staging running `NODE_ENV=production`, set `APP_ENV=staging`).
5. **Expose Local Webhook Endpoint via HTTPS Tunnel (for Webhook Testing)**
   - Razorpay webhooks require a publicly reachable HTTPS URL. During local testing, run a tunnel to your backend port (`5000`):
     - Example with `cloudflared` or `ngrok`:
       `ngrok http 5000`
     - Copy the HTTPS forwarding URL (e.g., `https://your-tunnel.ngrok-free.app`).
6. **Configure Webhook in Razorpay Test Dashboard**
   - Go to **Developers -> Webhooks -> + Add New Webhook** (still in **Test Mode**).
   - **Webhook URL:** `<YOUR_HTTPS_TUNNEL_URL>/api/v1/webhooks/razorpay`
   - **Secret:** Set a strong random webhook secret matching `RAZORPAY_WEBHOOK_SECRET` in `server/.env`.
   - **Active Events:** Select:
     - `payment.authorized`
     - `payment.captured`
     - `payment.failed`
     - `order.paid`
     - `refund.processed`
     - `refund.failed`
7. **Start Backend & Frontend Locally**
   - Terminal / workspace command:
     - Backend: `npm --prefix server run dev`
     - Frontend: `npm --prefix client run dev`
   - Check `/api/v1/health/ready` (`200 OK`) before testing flows.
8. **Run End-to-End Test Mode Rental / Service Checkout**
   - Place a rental booking (or service order) as a verified student, accept as owner/provider, and click **Proceed to Checkout**.
   - Verify the banner: `"RAZORPAY TEST MODE – This is a simulated payment. No real money will be charged."`
   - Click **Pay with Razorpay (Test Mode)** to open Razorpay Standard Checkout (`checkout.razorpay.com/v1/checkout.js`).
   - Use **Razorpay Test Mode payment methods** documented in the Razorpay test panel (such as test UPI ID `success@razorpay` or Razorpay test card / netbanking OTP simulation — never enter real bank/card details).
9. **Observe Authoritative Server Verification & Webhooks**
   - The frontend sends `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` to `POST /api/v1/payments/razorpay/verify`.
   - CampusX verifies the HMAC-SHA256 signature with `RAZORPAY_KEY_SECRET`, queries Razorpay (`fetchPayment`), and confirms the booking / service order **only when `status === 'captured'`** (payments remaining in `authorized` move to `AUTHORIZED` without premature confirmation).
   - Webhooks arriving at `POST /api/v1/webhooks/razorpay` verify `X-Razorpay-Signature` on raw bytes and deduplicate `x-razorpay-event-id` via `RazorpayWebhookEvent`.
10. **Verify Test Mode Refunds (Admin Only)**
    - When a booking dispute resolves with a deposit refund (`RESOLVED` with `refundAmountPaise > 0`), or an order is cancelled / admin-adjusted, open **Admin -> Transactions -> Payments & Test Gateway** or **Admin -> Disputes -> Detail** and issue a partial or full **Razorpay Test Refund** (`POST /api/v1/payments/:paymentId/refunds`).
11. **Switching Back to Local Mock Mode**
    - Set `PAYMENT_PROVIDER=mock` and `MOCK_PAYMENTS_ENABLED=true` in `server/.env` to use CampusX offline simulation mode (`MOCK`) without external Razorpay keys.
