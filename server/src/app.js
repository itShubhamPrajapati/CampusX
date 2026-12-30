import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { noStoreCache } from './middleware/csrfOrigin.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { attachRequestContext } from './middleware/requestContext.js';
import { sanitizeInput } from './middleware/sanitizeInput.js';
import { logStructured } from './utils/logger.js';
import { recordHttpMetric } from './utils/requestMetrics.js';
import healthRoutes from './modules/health/health.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import userRoutes from './modules/users/user.routes.js';
import collegeRoutes from './modules/colleges/college.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import rentalRoutes from './modules/rentals/rental.routes.js';
import bookingRoutes from './modules/bookings/booking.routes.js';
import paymentRoutes from './modules/payments/payment.routes.js';
import webhookRoutes from './modules/payments/webhook.routes.js';
import depositRoutes from './modules/deposits/deposit.routes.js';
import handoverRoutes from './modules/handovers/handover.routes.js';
import disputeRoutes from './modules/disputes/dispute.routes.js';
import serviceProfileRoutes from './modules/serviceProfiles/serviceProfile.routes.js';
import serviceRoutes from './modules/services/service.routes.js';
import serviceOrderRoutes from './modules/serviceOrders/serviceOrder.routes.js';
import chatRoutes from './modules/chat/chat.routes.js';
import notificationRoutes from './modules/notifications/notification.routes.js';
import reviewRoutes from './modules/reviews/review.routes.js';
import reportRoutes from './modules/reports/report.routes.js';
import platformSettingsRoutes from './modules/admin/platformSettings.routes.js';
import privacyRoutes from './modules/privacy/privacy.routes.js';
import adminPrivacyRoutes from './modules/privacy/adminPrivacy.routes.js';
import marketplaceRoutes from './modules/marketplace/marketplace.routes.js';
import collegeStoreRoutes from './modules/collegeStore/collegeStore.routes.js';
import adminCollegeStoreRoutes from './modules/collegeStore/adminCollegeStore.routes.js';
import purchaseOrderRoutes from './modules/purchaseOrders/purchaseOrder.routes.js';
import documentRoutes from './modules/documents/document.routes.js';
import savedItemsRoutes from './modules/savedItems/savedItems.routes.js';
import { UPLOADS_ROOT_DIR } from './services/storage/local.provider.js';

const app = express();
app.disable('x-powered-by');
if (env.APP_ENV === 'staging' || env.APP_ENV === 'production') {
  // Trust reverse proxy headers cleanly for rate-limiting and secure TLS cookies in hosted deployments
  app.set('trust proxy', 1);
}
app.use(attachRequestContext);

// Security headers including CSP tuned for SPA, Razorpay Test Mode Checkout, Cloudinary, and WebSockets
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
        frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'],
        connectSrc: [
          "'self'",
          ...env.ALLOWED_ORIGINS,
          'https://api.razorpay.com',
          'https://lumberjack.razorpay.com',
        ],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
  })
);

// CORS restricted to configured frontend origins
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

// Rate limiting on API routes
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 100 : 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many requests. Please try again shortly.',
      code: 'RATE_LIMIT_EXCEEDED',
      errors: null,
    });
  },
});

app.use('/api', apiLimiter);

// Gateway webhooks requiring exact raw request body MUST be mounted before express.json()
app.use('/api/v1/webhooks', webhookRoutes);

// Request body and cookie parsers + NoSQL operator sanitization
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(cookieParser());
app.use(sanitizeInput);

// Structured operational request logging & in-memory metrics (never records bodies, cookies, tokens, or PII)
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    recordHttpMetric({
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
    });
    if (env.NODE_ENV === 'test') return;
    const isHealthProbe = req.originalUrl.startsWith('/api/v1/health');
    if (
      res.statusCode >= 500 ||
      (!isHealthProbe && (env.LOG_LEVEL === 'info' || env.LOG_LEVEL === 'debug')) ||
      (isHealthProbe && env.LOG_LEVEL === 'debug')
    ) {
      logStructured(res.statusCode >= 500 ? 'error' : 'info', 'http_request', {
        requestId: req.requestId || null,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        statusCode: res.statusCode,
        durationMs,
        actorId: req.user?.id || null,
      });
    }
  });
  next();
});

// Health & readiness endpoints
app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/platform-settings', platformSettingsRoutes);

// Controlled static serving for local product images strictly in non-production local mode
if (env.IMAGE_STORAGE_PROVIDER === 'local' && env.APP_ENV !== 'production') {
  app.use('/uploads', express.static(UPLOADS_ROOT_DIR));
}

// Phase 2 & Phase 3 domain routes (private & financial namespaces disable caching)
app.use('/api/v1/auth', noStoreCache, authRoutes);
app.use('/api/v1/users', noStoreCache, userRoutes);
app.use('/api/v1/colleges', collegeRoutes);
app.use('/api/v1/admin', noStoreCache, adminRoutes);
app.use('/api/v1/admin/privacy', noStoreCache, adminPrivacyRoutes);
app.use('/api/v1/admin/college-store', noStoreCache, adminCollegeStoreRoutes);
app.use('/api/v1/privacy', noStoreCache, privacyRoutes);
app.use('/api/v1/marketplace', noStoreCache, marketplaceRoutes);
app.use('/api/v1/college-store', noStoreCache, collegeStoreRoutes);
app.use('/api/v1/purchase-orders', noStoreCache, purchaseOrderRoutes);
app.use('/api/v1/documents', noStoreCache, documentRoutes);
app.use('/api/v1/saved-items', noStoreCache, savedItemsRoutes);
app.use('/api/v1/rentals', rentalRoutes);
app.use('/api/v1/bookings', noStoreCache, bookingRoutes);
app.use('/api/v1/payments', noStoreCache, paymentRoutes);
app.use('/api/v1/deposits', noStoreCache, depositRoutes);
app.use('/api/v1/handovers', noStoreCache, handoverRoutes);
app.use('/api/v1/disputes', noStoreCache, disputeRoutes);
app.use('/api/v1/service-profiles', serviceProfileRoutes);
app.use('/api/v1/services', serviceRoutes);
app.use('/api/v1/service-orders', noStoreCache, serviceOrderRoutes);
app.use('/api/v1/conversations', noStoreCache, chatRoutes);
app.use('/api/v1/notifications', noStoreCache, notificationRoutes);
app.use('/api/v1/reviews', reviewRoutes);
app.use('/api/v1/reports', noStoreCache, reportRoutes);

// 404 & centralized error handling
app.use(notFound);
app.use(errorHandler);

export default app;

