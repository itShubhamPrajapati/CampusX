import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../../../config/env.js';
import { ApiError } from '../../../utils/ApiError.js';

function readRazorpayRuntimeConfig() {
  const nodeEnv = process.env.NODE_ENV || env.NODE_ENV;
  const appEnv =
    process.env.APP_ENV ||
    (nodeEnv === 'production' && !process.env.APP_ENV ? 'production' : env.APP_ENV) ||
    'development';
  const mode = process.env.RAZORPAY_MODE || env.RAZORPAY_MODE || '';
  const keyId = (process.env.RAZORPAY_KEY_ID ?? env.RAZORPAY_KEY_ID ?? '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET ?? env.RAZORPAY_KEY_SECRET ?? '').trim();
  const webhookSecret = (
    process.env.RAZORPAY_WEBHOOK_SECRET ??
    env.RAZORPAY_WEBHOOK_SECRET ??
    ''
  ).trim();
  const currency = (process.env.RAZORPAY_CURRENCY ?? env.RAZORPAY_CURRENCY ?? 'INR').trim();

  if ((nodeEnv === 'production' && appEnv !== 'staging') || appEnv === 'production' || mode !== 'test') {
    throw new ApiError(
      503,
      'Razorpay Test Mode is disabled in this environment.',
      'RAZORPAY_MODE_DISABLED'
    );
  }

  if (!keyId || !keySecret) {
    throw new ApiError(
      503,
      'Razorpay Test Mode credentials are not configured on the server.',
      'RAZORPAY_CONFIG_MISSING'
    );
  }

  if (!keyId.startsWith('rzp_test_')) {
    throw new ApiError(
      503,
      'Only Razorpay Test Mode keys (rzp_test_*) are permitted in Phase 9.',
      'RAZORPAY_LIVE_KEY_FORBIDDEN'
    );
  }

  return {
    mode: 'test',
    keyId,
    keySecret,
    webhookSecret,
    currency,
  };
}

function timingSafeHexMatch(expectedHex, providedSignature) {
  if (!expectedHex || !providedSignature || typeof providedSignature !== 'string') {
    return false;
  }
  const cleanProvided = providedSignature.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(cleanProvided)) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(cleanProvided, 'hex');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function mapSdkError(error, fallbackMessage) {
  const description =
    error?.error?.description ||
    error?.description ||
    error?.message ||
    fallbackMessage;
  const statusCode = Number(error?.statusCode);
  if (statusCode >= 400 && statusCode < 500) {
    return new ApiError(400, description, 'RAZORPAY_REQUEST_REJECTED');
  }
  return new ApiError(
    502,
    fallbackMessage,
    'RAZORPAY_GATEWAY_ERROR'
  );
}

function createSdkClient() {
  const cfg = readRazorpayRuntimeConfig();
  return {
    cfg,
    client: new Razorpay({
      key_id: cfg.keyId,
      key_secret: cfg.keySecret,
    }),
  };
}

export const razorpayPaymentProvider = {
  name: 'RAZORPAY',
  environment: 'TEST',

  getPublicKeyId() {
    return readRazorpayRuntimeConfig().keyId;
  },

  async createOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
    const { cfg, client } = createSdkClient();
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      throw new ApiError(400, 'Razorpay order amount must be a positive integer in paise.', 'INVALID_ORDER_AMOUNT');
    }
    if (currency !== cfg.currency) {
      throw new ApiError(400, `Unsupported currency ${currency}.`, 'INVALID_CURRENCY');
    }

    try {
      const order = await client.orders.create({
        amount: amountPaise,
        currency,
        receipt,
        notes,
        payment_capture: 1,
      });
      return order;
    } catch (error) {
      throw mapSdkError(error, 'Failed to create Razorpay test order.');
    }
  },

  async fetchOrder(orderId) {
    const { client } = createSdkClient();
    try {
      return await client.orders.fetch(orderId);
    } catch (error) {
      throw mapSdkError(error, 'Unable to fetch Razorpay order status.');
    }
  },

  async fetchOrderPayments(orderId) {
    const { client } = createSdkClient();
    try {
      return await client.orders.fetchPayments(orderId);
    } catch (error) {
      throw mapSdkError(error, 'Unable to fetch Razorpay payments for this order.');
    }
  },

  async fetchPayment(paymentId) {
    const { client } = createSdkClient();
    try {
      return await client.payments.fetch(paymentId);
    } catch (error) {
      throw mapSdkError(error, 'Unable to fetch Razorpay payment details.');
    }
  },

  verifyCheckoutSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
    const { keySecret } = readRazorpayRuntimeConfig();
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return false;
    }
    const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
    const expected = crypto.createHmac('sha256', keySecret).update(payload).digest('hex');
    return timingSafeHexMatch(expected, razorpaySignature);
  },

  verifyWebhookSignature({ rawBody, signature }) {
    const { webhookSecret } = readRazorpayRuntimeConfig();
    if (!webhookSecret || !rawBody || !signature) {
      return false;
    }
    const payloadBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(payloadBuffer)
      .digest('hex');
    return timingSafeHexMatch(expected, signature);
  },

  async createRefund({ paymentId, amountPaise, notes = {}, speed = 'normal' }) {
    const { client } = createSdkClient();
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      throw new ApiError(400, 'Refund amount must be a positive integer in paise.', 'INVALID_REFUND_AMOUNT');
    }
    try {
      return await client.payments.refund(paymentId, {
        amount: amountPaise,
        speed,
        notes,
      });
    } catch (error) {
      throw mapSdkError(error, 'Razorpay test refund creation failed.');
    }
  },

  async fetchRefund(paymentId, refundId) {
    const { client } = createSdkClient();
    try {
      if (refundId && client.refunds?.fetch) {
        return await client.refunds.fetch(refundId);
      }
      return await client.payments.fetchRefund(paymentId, refundId);
    } catch (error) {
      throw mapSdkError(error, 'Unable to fetch Razorpay refund status.');
    }
  },
};
