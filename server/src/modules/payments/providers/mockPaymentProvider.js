import crypto from 'node:crypto';
import { env } from '../../../config/env.js';
import { ApiError } from '../../../utils/ApiError.js';

function assertMockPaymentsAllowed() {
  const activeNodeEnv = process.env.NODE_ENV || env.NODE_ENV;
  const activeAppEnv =
    process.env.APP_ENV ||
    (activeNodeEnv === 'production' ? 'production' : env.APP_ENV || 'development');
  const activeMockFlag =
    process.env.MOCK_PAYMENTS_ENABLED !== undefined
      ? process.env.MOCK_PAYMENTS_ENABLED === 'true'
      : env.MOCK_PAYMENTS_ENABLED === true;
  const allowInStaging =
    process.env.ALLOW_MOCK_PAYMENTS_IN_STAGING !== undefined
      ? process.env.ALLOW_MOCK_PAYMENTS_IN_STAGING === 'true'
      : env.ALLOW_MOCK_PAYMENTS_IN_STAGING === true;

  const isDevOrTest =
    (activeAppEnv === 'development' && activeNodeEnv !== 'production') || activeNodeEnv === 'test';
  const isAllowedStagingMock = activeAppEnv === 'staging' && allowInStaging;

  if (
    activeAppEnv === 'production' ||
    (activeNodeEnv === 'production' && !isAllowedStagingMock) ||
    (!isDevOrTest && !isAllowedStagingMock) ||
    !activeMockFlag ||
    env.MOCK_PAYMENTS_ENABLED !== true
  ) {
    throw new ApiError(
      403,
      'Mock payment simulation is disabled in this environment.',
      'MOCK_PAYMENTS_DISABLED'
    );
  }
}

export const mockPaymentProvider = {
  name: 'MOCK',
  environment: 'MOCK',

  initiateCheckout({ booking = null, serviceOrder = null, paymentMethod = 'MOCK_UPI' }) {
    assertMockPaymentsAllowed();
    const token = crypto.randomBytes(9).toString('hex').toUpperCase();
    return {
      provider: 'MOCK',
      providerEnvironment: 'MOCK',
      providerPaymentId: `MOCKPAY_${token}`,
      orderReceipt: `CX-MOCK-${token.slice(0, 8)}`,
      paymentMethod,
      isDemoSimulation: true,
      bannerLabel: 'CAMPUSX DEMO PAYMENT SYSTEM',
      ...(booking
        ? {
            bookingSummary: {
              bookingId: booking._id.toString(),
              rentalAmountPaise: booking.priceSnapshot?.rentalTotalPaise ?? 0,
              depositAmountPaise: booking.priceSnapshot?.depositPaise ?? 0,
              totalPayablePaise: booking.priceSnapshot?.estimatedTotalPaise ?? 0,
            },
          }
        : {}),
      ...(serviceOrder
        ? {
            serviceOrderSummary: {
              serviceOrderId: serviceOrder._id.toString(),
              serviceAmountPaise: serviceOrder.priceSnapshot?.servicePricePaise ?? 0,
              totalPayablePaise: serviceOrder.priceSnapshot?.totalPaise ?? 0,
            },
          }
        : {}),
    };
  },

  completeOutcome({ payment, outcome, failureReason = '' }) {
    assertMockPaymentsAllowed();

    if (outcome === 'SUCCEEDED') {
      const receiptSuffix = crypto.randomBytes(4).toString('hex').toUpperCase();
      return {
        status: 'SUCCEEDED',
        receiptNumber: `CX-DEMO-${receiptSuffix}`,
        failureReason: '',
        providerPaymentId: payment.providerPaymentId,
      };
    }

    return {
      status: 'FAILED',
      receiptNumber: '',
      failureReason:
        failureReason?.trim() || 'Simulated demo payment declined for testing.',
      providerPaymentId: payment.providerPaymentId,
    };
  },

  async createOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
    assertMockPaymentsAllowed();
    const token = crypto.randomBytes(8).toString('hex').toUpperCase();
    return {
      id: `MOCKORD_${token}`,
      amount: amountPaise,
      currency,
      receipt,
      status: 'created',
      notes,
    };
  },

  async fetchOrder(orderId) {
    assertMockPaymentsAllowed();
    return { id: orderId, status: 'created', currency: 'INR' };
  },

  async fetchPayment(paymentId) {
    assertMockPaymentsAllowed();
    return { id: paymentId, status: 'captured', currency: 'INR' };
  },

  verifyCheckoutSignature() {
    return true;
  },

  verifyWebhookSignature() {
    return false;
  },

  async createRefund({ paymentId, amountPaise, notes = {} }) {
    assertMockPaymentsAllowed();
    const token = crypto.randomBytes(6).toString('hex').toUpperCase();
    return {
      id: `MOCKRFND_${token}`,
      payment_id: paymentId,
      amount: amountPaise,
      currency: 'INR',
      status: 'processed',
      notes,
    };
  },

  async fetchRefund(refundId) {
    assertMockPaymentsAllowed();
    return { id: refundId, status: 'processed', currency: 'INR' };
  },
};
