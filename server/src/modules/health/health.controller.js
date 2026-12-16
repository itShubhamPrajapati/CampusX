import { getDatabaseStatus } from '../../config/db.js';
import { env } from '../../config/env.js';
import { sendSuccess } from '../../utils/ApiResponse.js';

export function getHealth(_req, res) {
  const database = getDatabaseStatus();

  return sendSuccess(res, {
    statusCode: 200,
    message: 'CampusX API is operational',
    data: {
      application: 'CampusX',
      tagline: 'Rent. Share. Earn. Connect.',
      status: 'ok',
      environment: env.NODE_ENV,
      appEnv: env.APP_ENV,
      paymentProvider: env.PAYMENT_PROVIDER,
      razorpayMode: env.PAYMENT_PROVIDER === 'razorpay' ? env.RAZORPAY_MODE : null,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database,
    },
  });
}

export function getReadiness(_req, res) {
  const database = getDatabaseStatus();

  if (!database.isReady) {
    res.set('Retry-After', '5');
    return res.status(503).json({
      success: false,
      message: 'Service is not ready because MongoDB is unavailable.',
      code: 'DATABASE_UNAVAILABLE',
      errors: {
        database,
      },
    });
  }

  return sendSuccess(res, {
    statusCode: 200,
    message: 'CampusX API is ready to accept traffic',
    data: {
      application: 'CampusX',
      status: 'ready',
      timestamp: new Date().toISOString(),
      database,
    },
  });
}

