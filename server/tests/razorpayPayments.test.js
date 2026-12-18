import crypto from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { validateEnvConfig } from '../src/config/env.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { DepositHold } from '../src/models/DepositHold.js';
import { DepositLedgerEntry } from '../src/models/DepositLedgerEntry.js';
import { Dispute } from '../src/models/Dispute.js';
import { Payment } from '../src/models/Payment.js';
import { RazorpayWebhookEvent } from '../src/models/RazorpayWebhookEvent.js';
import { Refund } from '../src/models/Refund.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { Service } from '../src/models/Service.js';
import { ServiceOrder } from '../src/models/ServiceOrder.js';
import { User } from '../src/models/User.js';
import {
  clearPaymentProviderOverrides,
  setPaymentProviderOverride,
} from '../src/modules/payments/providers/paymentProviderFactory.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

const TEST_KEY_ID = 'rzp_test_campusx_unit_001';
const TEST_KEY_SECRET = 'rzp_test_secret_campusx_phase9_key';
const TEST_WEBHOOK_SECRET = 'rzp_test_webhook_secret_campusx_phase9';

let replSet;

function futureDateStr(daysFromToday) {
  const now = new Date();
  const future = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysFromToday)
  );
  return future.toISOString().slice(0, 10);
}

function signCheckoutHmac(orderId, paymentId, secret = TEST_KEY_SECRET) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

function signWebhookHmac(rawBody, secret = TEST_WEBHOOK_SECRET) {
  return crypto
    .createHmac('sha256', secret)
    .update(Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8'))
    .digest('hex');
}

function createFakeRazorpayProvider({
  ordersMap = new Map(),
  paymentsMap = new Map(),
  refundsMap = new Map(),
  failCreateOrder = false,
} = {}) {
  let seq = 1;
  return {
    name: 'RAZORPAY',
    environment: 'TEST',
    ordersMap,
    paymentsMap,
    refundsMap,
    createOrderCalls: 0,

    getPublicKeyId() {
      return TEST_KEY_ID;
    },

    async createOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
      this.createOrderCalls += 1;
      if (failCreateOrder) {
        throw new Error('Simulated Razorpay gateway timeout');
      }
      const id = `order_test_${String(seq++).padStart(4, '0')}`;
      const order = {
        id,
        amount: amountPaise,
        amount_paid: 0,
        amount_due: amountPaise,
        currency,
        receipt,
        status: 'created',
        notes,
      };
      ordersMap.set(id, order);
      return order;
    },

    async fetchOrder(orderId) {
      return ordersMap.get(orderId) || null;
    },

    async fetchOrderPayments(orderId) {
      const items = [...paymentsMap.values()].filter((p) => p.order_id === orderId);
      return { items };
    },

    async fetchPayment(paymentId) {
      return paymentsMap.get(paymentId) || null;
    },

    verifyCheckoutSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
      const expected = signCheckoutHmac(razorpayOrderId, razorpayPaymentId);
      return expected === String(razorpaySignature || '').trim().toLowerCase();
    },

    verifyWebhookSignature({ rawBody, signature }) {
      const expected = signWebhookHmac(rawBody);
      return expected === String(signature || '').trim().toLowerCase();
    },

    async createRefund({ paymentId, amountPaise, notes = {} }) {
      const id = `rfnd_test_${String(seq++).padStart(4, '0')}`;
      const refund = {
        id,
        payment_id: paymentId,
        amount: amountPaise,
        currency: 'INR',
        status: 'processed',
        notes,
      };
      refundsMap.set(id, refund);
      return refund;
    },

    async fetchRefund(_paymentId, refundId) {
      return refundsMap.get(refundId) || null;
    },
  };
}

async function createAccount({
  fullName,
  email,
  collegeId = null,
  studentId = undefined,
  role = 'STUDENT',
}) {
  const passwordHash = await hashPassword('StrongPassword123');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    ...(studentId ? { studentId } : {}),
    department: 'Computer Science',
    academicYear: 'THIRD_YEAR',
    role,
    emailVerifiedAt: new Date(),
    verificationStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

describe('Phase 9 Razorpay Payment Gateway Integration (Test Mode Only)', () => {
  let college;
  let otherCollege;
  let owner;
  let renter;
  let outsider;
  let adminUser;
  let otherAdmin;
  let item;
  let service;
  let fakeProvider;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    clearPaymentProviderOverrides();
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  });

  beforeEach(async () => {
    process.env.PAYMENT_PROVIDER = 'razorpay';
    process.env.RAZORPAY_MODE = 'test';
    process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
    process.env.RAZORPAY_CURRENCY = 'INR';

    fakeProvider = createFakeRazorpayProvider();
    setPaymentProviderOverride('RAZORPAY', fakeProvider);

    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      RentalItem.deleteMany({}),
      Service.deleteMany({}),
      Booking.deleteMany({}),
      ServiceOrder.deleteMany({}),
      Payment.deleteMany({}),
      DepositHold.deleteMany({}),
      DepositLedgerEntry.collection.deleteMany({}),
      Dispute.deleteMany({}),
      RazorpayWebhookEvent.deleteMany({}),
      Refund.deleteMany({}),
      AuditLog.collection.deleteMany({}),
    ]);

    college = await College.create({
      name: 'CampusX Institute of Technology',
      code: 'CXIT',
      emailDomains: ['cxit.ac.in'],
      timeZone: 'Asia/Kolkata',
      status: 'ACTIVE',
    });

    otherCollege = await College.create({
      name: 'Other Campus Institute',
      code: 'OCI',
      emailDomains: ['oci.ac.in'],
      timeZone: 'Asia/Kolkata',
      status: 'ACTIVE',
    });

    owner = await createAccount({
      fullName: 'Aarav Owner',
      email: 'owner@cxit.ac.in',
      collegeId: college._id,
      studentId: 'CXIT-101',
    });

    renter = await createAccount({
      fullName: 'Neha Renter',
      email: 'renter@cxit.ac.in',
      collegeId: college._id,
      studentId: 'CXIT-102',
    });

    outsider = await createAccount({
      fullName: 'Rohan Outsider',
      email: 'outsider@cxit.ac.in',
      collegeId: college._id,
      studentId: 'CXIT-103',
    });

    adminUser = await createAccount({
      fullName: 'Campus Admin',
      email: 'admin@cxit.ac.in',
      collegeId: college._id,
      role: 'ADMIN',
    });

    otherAdmin = await createAccount({
      fullName: 'Other College Admin',
      email: 'admin@oci.ac.in',
      collegeId: otherCollege._id,
      role: 'ADMIN',
    });

    item = await RentalItem.create({
      ownerId: owner.user._id,
      collegeId: college._id,
      title: 'Canon EOS M50 Mirrorless Camera',
      description: 'Complete DSLR/mirrorless camera kit for campus events.',
      category: 'PHOTOGRAPHY',
      condition: 'LIKE_NEW',
      images: [
        {
          url: '/uploads/rentals/cam.jpg',
          publicId: 'rentals/cam.jpg',
          storageProvider: 'local',
          alt: 'Camera',
        },
      ],
      pricing: { perDayPaise: 20000, perWeekPaise: 100000 },
      depositPaise: 50000,
      minRentalDays: 1,
      maxRentalDays: 14,
      pickupLocation: 'Main Block Atrium',
      status: 'ACTIVE',
    });

    service = await Service.create({
      providerId: owner.user._id,
      collegeId: college._id,
      title: 'Technical Poster & PPT Design',
      slug: 'technical-poster-ppt-design',
      description: 'High quality academic presentation design completed cleanly in 2 days.',
      category: 'PRESENTATION_DESIGN',
      pricing: { fixedPricePaise: 30000 },
      deliveryDays: 2,
      revisionsIncluded: 1,
      policyAccepted: true,
      thumbnail: {
        url: '/uploads/services/ppt.jpg',
        publicId: 'services/ppt.jpg',
        storageProvider: 'local',
      },
      galleryImages: [
        {
          url: '/uploads/services/ppt.jpg',
          publicId: 'services/ppt.jpg',
          storageProvider: 'local',
          alt: 'Poster Design',
        },
      ],
      status: 'ACTIVE',
    });
  });

  afterEach(() => {
    process.env.PAYMENT_PROVIDER = 'mock';
    clearPaymentProviderOverrides();
  });

  it('enforces environment validation and blocks Razorpay test mode in production', () => {
    expect(() =>
      validateEnvConfig({
        NODE_ENV: 'development',
        PAYMENT_PROVIDER: 'razorpay',
        RAZORPAY_MODE: 'test',
      })
    ).toThrow(/RAZORPAY_KEY_ID is required/);

    expect(() =>
      validateEnvConfig({
        NODE_ENV: 'development',
        PAYMENT_PROVIDER: 'razorpay',
        RAZORPAY_MODE: 'test',
        RAZORPAY_KEY_ID: 'rzp_live_forbidden123',
        RAZORPAY_KEY_SECRET: 'secret_val',
        RAZORPAY_WEBHOOK_SECRET: 'webhook_val',
      })
    ).toThrow(/rzp_test_/);

    expect(() =>
      validateEnvConfig({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/campusx',
        CLIENT_URL: 'https://campusx.example.com',
        PAYMENT_PROVIDER: 'razorpay',
        RAZORPAY_MODE: 'test',
        RAZORPAY_KEY_ID: TEST_KEY_ID,
        RAZORPAY_KEY_SECRET: TEST_KEY_SECRET,
        RAZORPAY_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
        STUDENT_AUTH_PROVIDER: 'firebase',
        FIREBASE_PROJECT_ID: 'campusx-prod-test',
        FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@campusx-prod-test.iam.gserviceaccount.com',
        FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nTESTKEYDATA\\n-----END PRIVATE KEY-----\\n',
        JWT_ACCESS_SECRET: 'A_Very_Strong_Production_Access_Secret_Key_2026!',
        OTP_PEPPER: 'Strong_OTP_Pepper_Value_2026',
        MAIL_MODE: 'smtp',
        MAIL_FROM: 'no-reply@campusx.example.com',
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: '587',
        SMTP_USER: 'mailer',
        SMTP_PASS: 'smtp-pass',
        COOKIE_SECURE: 'true',
        IMAGE_STORAGE_PROVIDER: 'cloudinary',
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: 'secret',
      })
    ).toThrow(/RAZORPAY_MODE=test is forbidden in production/);
  });

  it('creates idempotent Razorpay booking order, distinguishes authorized vs captured, and confirms booking with deposit ledger', async () => {
    // 1. Create & accept booking (2 days * ₹200 = ₹400 + ₹500 deposit = ₹900 = 90000 paise)
    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', 'booking-req-rzp-1')
      .send({
        itemId: item._id.toString(),
        startDate: futureDateStr(2),
        endDate: futureDateStr(4),
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.booking.id;

    const acceptRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(acceptRes.status).toBe(200);

    // 2. Non-renter cannot initiate checkout
    const outsiderInit = await request(app)
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({});
    expect(outsiderInit.status).toBe(403);

    // 3. Initiate Razorpay checkout with Idempotency-Key (never exposes secrets)
    const initRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', 'rzp-book-idem-1')
      .send({ amountPaise: 100 }); // tampered client amount ignored
    expect(initRes.status).toBe(201);
    expect(initRes.body.data.payment.provider).toBe('RAZORPAY');
    expect(initRes.body.data.payment.providerEnvironment).toBe('TEST');
    expect(initRes.body.data.payment.totalPayablePaise).toBe(90000);
    expect(initRes.body.data.checkout.orderId).toBe('order_test_0001');
    expect(initRes.body.data.checkout.keyId).toBe(TEST_KEY_ID);
    expect(initRes.body.data.checkout.amountPaise).toBe(90000);
    expect(JSON.stringify(initRes.body)).not.toContain(TEST_KEY_SECRET);
    expect(JSON.stringify(initRes.body)).not.toContain(TEST_WEBHOOK_SECRET);

    // Idempotent retry returns same Razorpay order without calling createOrder again
    const retryRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', 'rzp-book-idem-1')
      .send({});
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.checkout.orderId).toBe('order_test_0001');
    expect(fakeProvider.createOrderCalls).toBe(1);

    // 4. Rejects mock-complete endpoint on a RAZORPAY payment
    const mockHackRes = await request(app)
      .post(`/api/v1/payments/${initRes.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ outcome: 'SUCCEEDED' });
    expect(mockHackRes.status).toBe(403);

    // 5. Rejects invalid checkout HMAC signature
    const badSigRes = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${renter.token}`)
      .send({
        razorpay_order_id: 'order_test_0001',
        razorpay_payment_id: 'pay_test_auth_1',
        razorpay_signature: 'a'.repeat(64),
      });
    expect(badSigRes.status).toBe(400);

    // 6. Authorized-only payment at gateway MUST NOT confirm booking or hold deposit
    fakeProvider.paymentsMap.set('pay_test_auth_1', {
      id: 'pay_test_auth_1',
      order_id: 'order_test_0001',
      amount: 90000,
      currency: 'INR',
      status: 'authorized',
      method: 'upi',
    });

    const authVerifyRes = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${renter.token}`)
      .send({
        razorpay_order_id: 'order_test_0001',
        razorpay_payment_id: 'pay_test_auth_1',
        razorpay_signature: signCheckoutHmac('order_test_0001', 'pay_test_auth_1'),
      });
    expect(authVerifyRes.status).toBe(202);
    expect(authVerifyRes.body.data.authorizedOnly).toBe(true);
    expect(authVerifyRes.body.data.captured).toBe(false);
    expect(authVerifyRes.body.data.payment.status).toBe('AUTHORIZED');
    expect(authVerifyRes.body.data.booking.status).toBe('PAYMENT_PENDING');
    expect(await DepositHold.countDocuments({ bookingId })).toBe(0);

    // 7. Captured payment confirms booking + creates DepositHold & Ledger atomically
    fakeProvider.paymentsMap.set('pay_test_auth_1', {
      id: 'pay_test_auth_1',
      order_id: 'order_test_0001',
      amount: 90000,
      currency: 'INR',
      status: 'captured',
      method: 'upi',
    });

    const captureRes = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${renter.token}`)
      .send({
        razorpay_order_id: 'order_test_0001',
        razorpay_payment_id: 'pay_test_auth_1',
        razorpay_signature: signCheckoutHmac('order_test_0001', 'pay_test_auth_1'),
      });
    expect(captureRes.status).toBe(200);
    expect(captureRes.body.data.captured).toBe(true);
    expect(captureRes.body.data.payment.status).toBe('SUCCEEDED');
    expect(captureRes.body.data.payment.paymentMethod).toBe('UPI');
    expect(captureRes.body.data.booking.status).toBe('CONFIRMED');
    expect(captureRes.body.data.depositHold.heldAmountPaise).toBe(50000);
    expect(await DepositHold.countDocuments({ bookingId })).toBe(1);
    expect(await DepositLedgerEntry.countDocuments({ bookingId })).toBe(1);
  });

  it('processes raw-body webhooks idempotently, rejects invalid webhook HMAC, handles out-of-order events, and prevents fallback to mock', async () => {
    // 1. Timeout/failure during Razorpay order creation MUST NOT silently fall back to MOCK
    setPaymentProviderOverride('RAZORPAY', createFakeRazorpayProvider({ failCreateOrder: true }));
    const bookingRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', 'booking-req-rzp-2')
      .send({
        itemId: item._id.toString(),
        startDate: futureDateStr(6),
        endDate: futureDateStr(8),
      });
    const bookingId = bookingRes.body.data.booking.id;
    await request(app)
      .patch(`/api/v1/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${owner.token}`);

    const failedInit = await request(app)
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({});
    expect(failedInit.status).toBe(502);
    expect(await Payment.countDocuments({ bookingId, provider: 'MOCK' })).toBe(0);

    // Restore working fake provider
    setPaymentProviderOverride('RAZORPAY', fakeProvider);
    const checkoutRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({});
    expect(checkoutRes.status).toBe(201);
    const orderId = checkoutRes.body.data.checkout.orderId;

    // 2. Reject invalid webhook signature cleanly
    const badWebhook = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', 'b'.repeat(64))
      .send(JSON.stringify({ event: 'payment.captured', payload: {} }));
    expect(badWebhook.status).toBe(401);

    // 3. Deliver valid payment.failed webhook first -> reverts booking hold cleanly for retry
    const failPayload = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_failed_01',
            order_id: orderId,
            amount: 90000,
            currency: 'INR',
            status: 'failed',
            error_code: 'BAD_REQUEST_ERROR',
            error_description: 'Test card declined',
          },
        },
      },
    });
    const failHookRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_fail_01')
      .set('X-Razorpay-Signature', signWebhookHmac(failPayload))
      .send(failPayload);
    expect(failHookRes.status).toBe(200);

    const revertedBooking = await Booking.findById(bookingId);
    expect(revertedBooking.status).toBe('ACCEPTED');

    // Retry creates new order -> payment.captured webhook confirms booking
    const retryCheckout = await request(app)
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({});
    expect(retryCheckout.status).toBe(201);
    const secondOrderId = retryCheckout.body.data.checkout.orderId;

    const capturePayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_cap_webhook_01',
            order_id: secondOrderId,
            amount: 90000,
            currency: 'INR',
            status: 'captured',
            method: 'card',
          },
        },
      },
    });

    const hook1 = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_cap_01')
      .set('X-Razorpay-Signature', signWebhookHmac(capturePayload))
      .send(capturePayload);
    expect(hook1.status).toBe(200);
    expect(hook1.body.data.duplicate).toBe(false);

    // Duplicate webhook event with same event ID does NOT double-confirm or fail
    const hookDup = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_cap_01')
      .set('X-Razorpay-Signature', signWebhookHmac(capturePayload))
      .send(capturePayload);
    expect(hookDup.status).toBe(200);
    expect(hookDup.body.data.duplicate).toBe(true);
    expect(await DepositHold.countDocuments({ bookingId })).toBe(1);

    // Out-of-order payment.authorized arriving AFTER capture NEVER downgrades SUCCEEDED payment
    const lateAuthPayload = JSON.stringify({
      event: 'payment.authorized',
      payload: {
        payment: {
          entity: {
            id: 'pay_cap_webhook_01',
            order_id: secondOrderId,
            amount: 90000,
            currency: 'INR',
            status: 'authorized',
            method: 'card',
          },
        },
      },
    });
    const lateAuthHook = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_late_auth_01')
      .set('X-Razorpay-Signature', signWebhookHmac(lateAuthPayload))
      .send(lateAuthPayload);
    expect(lateAuthHook.status).toBe(200);

    const confirmedBooking = await Booking.findById(bookingId);
    expect(confirmedBooking.status).toBe('CONFIRMED');
  });

  it('supports Service Order Razorpay checkout verification, status reconciliation, and authorized partial/full refunds', async () => {
    // 1. Place & accept service order
    const soRes = await request(app)
      .post('/api/v1/service-orders')
      .set('Authorization', `Bearer ${renter.token}`)
      .send({
        serviceId: service._id.toString(),
        requirements: { description: 'Design 12 slides for our DBMS capstone presentation.' },
      });
    expect(soRes.status).toBe(201);
    const serviceOrderId = soRes.body.data.order.id;

    await request(app)
      .patch(`/api/v1/service-orders/${serviceOrderId}/accept`)
      .set('Authorization', `Bearer ${owner.token}`);

    const checkoutRes = await request(app)
      .post(`/api/v1/service-orders/${serviceOrderId}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({});
    expect(checkoutRes.status).toBe(201);
    const paymentId = checkoutRes.body.data.payment.id;
    const orderId = checkoutRes.body.data.checkout.orderId;

    // 2. Simulate user closing modal after payment went through at gateway -> reconcile via /status
    fakeProvider.paymentsMap.set('pay_so_reconcile_1', {
      id: 'pay_so_reconcile_1',
      order_id: orderId,
      amount: 30000,
      currency: 'INR',
      status: 'captured',
      method: 'netbanking',
    });

    const statusRes = await request(app)
      .get(`/api/v1/payments/${paymentId}/status`)
      .set('Authorization', `Bearer ${renter.token}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.reconciled).toBe(true);
    expect(statusRes.body.data.payment.status).toBe('SUCCEEDED');
    expect(statusRes.body.data.serviceOrder.status).toBe('IN_PROGRESS');

    // 3. Test refunds authorization & balance enforcement
    // Student cannot trigger refund
    const studentRefundTry = await request(app)
      .post(`/api/v1/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({
        amountPaise: 10000,
        reasonCategory: 'ADMIN_ADJUSTMENT',
        reasonNote: 'Unauthorized student refund attempt.',
      });
    expect(studentRefundTry.status).toBe(403);

    // Cross-college admin cannot trigger refund
    const crossAdminTry = await request(app)
      .post(`/api/v1/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${otherAdmin.token}`)
      .send({
        amountPaise: 10000,
        reasonCategory: 'ADMIN_ADJUSTMENT',
        reasonNote: 'Cross college refund check.',
      });
    expect(crossAdminTry.status).toBe(403);

    // Partial refund ₹100 (10000 paise) succeeds
    const partialRefund = await request(app)
      .post(`/api/v1/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .set('Idempotency-Key', 'rfnd-partial-1')
      .send({
        amountPaise: 10000,
        reasonCategory: 'ADMIN_ADJUSTMENT',
        reasonNote: 'Partial service scope credit approved by department admin.',
      });
    expect(partialRefund.status).toBe(201);
    expect(partialRefund.body.data.payment.status).toBe('PARTIALLY_REFUNDED');
    expect(partialRefund.body.data.payment.refundedAmountPaise).toBe(10000);

    // Over-refund attempt (> remaining 20000 paise) rejected
    const overRefund = await request(app)
      .post(`/api/v1/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        amountPaise: 25000,
        reasonCategory: 'ADMIN_ADJUSTMENT',
        reasonNote: 'Over refund limit verification test.',
      });
    expect(overRefund.status).toBe(400);

    // Remaining refund ₹200 (20000 paise) completes full refund
    const finalRefund = await request(app)
      .post(`/api/v1/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        amountPaise: 20000,
        reasonCategory: 'ADMIN_ADJUSTMENT',
        reasonNote: 'Remaining service fee refund completed cleanly.',
      });
    expect(finalRefund.status).toBe(201);
    expect(finalRefund.body.data.payment.status).toBe('REFUNDED');
    expect(finalRefund.body.data.payment.refundedAmountPaise).toBe(30000);

    // Admin analytics overview separates Mock vs Razorpay Test metrics
    const overviewRes = await request(app)
      .get('/api/v1/admin/analytics/overview?preset=30d')
      .set('Authorization', `Bearer ${adminUser.token}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.simulatedFinanceSummary.razorpayTestPaymentVolumePaise).toBe(30000);
    expect(overviewRes.body.data.simulatedFinanceSummary.razorpayTestRefundedVolumePaise).toBe(30000);
    expect(overviewRes.body.data.simulatedFinanceSummary.mockSimulatedPaymentVolumePaise).toBe(0);
  });

  it('handles concurrent checkout verify and webhook safely, enforces dispute refund limits, and rejects mock gateway refunds', async () => {
    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', 'booking-req-rzp-concurrent')
      .send({
        itemId: item._id.toString(),
        startDate: futureDateStr(10),
        endDate: futureDateStr(12),
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.booking.id;

    await request(app)
      .patch(`/api/v1/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${owner.token}`);

    const checkoutRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({});
    expect(checkoutRes.status).toBe(201);
    const paymentId = checkoutRes.body.data.payment.id;
    const orderId = checkoutRes.body.data.checkout.orderId;

    fakeProvider.paymentsMap.set('pay_concurrent_1', {
      id: 'pay_concurrent_1',
      order_id: orderId,
      amount: 90000,
      currency: 'INR',
      status: 'captured',
      method: 'upi',
    });

    const capturePayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_concurrent_1',
            order_id: orderId,
            amount: 90000,
            currency: 'INR',
            status: 'captured',
            method: 'upi',
          },
        },
      },
    });

    // Race verify endpoint and captured webhook simultaneously
    const [verifyRes, hookRes] = await Promise.all([
      request(app)
        .post('/api/v1/payments/razorpay/verify')
        .set('Authorization', `Bearer ${renter.token}`)
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: 'pay_concurrent_1',
          razorpay_signature: signCheckoutHmac(orderId, 'pay_concurrent_1'),
        }),
      request(app)
        .post('/api/v1/webhooks/razorpay')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-event-id', 'evt_concurrent_cap_1')
        .set('X-Razorpay-Signature', signWebhookHmac(capturePayload))
        .send(capturePayload),
    ]);

    expect([200, 409]).toContain(verifyRes.status);
    expect([200, 409]).toContain(hookRes.status);
    const finalBooking = await Booking.findById(bookingId);
    expect(finalBooking.status).toBe('CONFIRMED');
    expect(await DepositHold.countDocuments({ bookingId })).toBe(1);

    // Move booking to ACTIVE -> open dispute cleanly via API -> resolve with PARTIAL_REFUND (35000 / 15000)
    await Booking.updateOne({ _id: bookingId }, { $set: { status: 'ACTIVE', activeAt: new Date() } });
    const openDisputeRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/disputes`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        reasonCategory: 'DAMAGE_TO_ITEM',
        title: 'Lens cap crack observed on return',
        description: 'Minor accessory damage documented clearly during return check.',
        requestedDeductionPaise: 15000,
      });
    expect(openDisputeRes.status).toBe(201);
    const disputeId = openDisputeRes.body.data.dispute.id;

    const resolveRes = await request(app)
      .post(`/api/v1/admin/disputes/${disputeId}/resolve`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        resolution: 'PARTIAL_REFUND',
        refundAmountPaise: 35000,
        forfeitedAmountPaise: 15000,
        resolutionNote: 'Approved 150 INR deduction for lens cap replacement.',
      });
    expect(resolveRes.status).toBe(200);

    // Exceeding dispute refund cap rejected
    const tooLargeDisputeRefund = await request(app)
      .post(`/api/v1/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        amountPaise: 40000,
        reasonCategory: 'DISPUTE_SETTLEMENT',
        reasonNote: 'Exceeds resolved dispute refund limit check.',
      });
    expect(tooLargeDisputeRefund.status).toBe(400);

    // Approved dispute refund (35000 paise) succeeds and settles via refund.processed webhook idempotently
    const okDisputeRefund = await request(app)
      .post(`/api/v1/payments/${paymentId}/refunds`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        amountPaise: 35000,
        reasonCategory: 'DISPUTE_SETTLEMENT',
        reasonNote: 'Dispute partial refund transfer via Razorpay Test Mode.',
      });
    expect(okDisputeRefund.status).toBe(201);
    const refundId = okDisputeRefund.body.data.refund.providerRefundId;

    const refundHookPayload = JSON.stringify({
      event: 'refund.processed',
      payload: {
        refund: {
          entity: {
            id: refundId,
            payment_id: 'pay_concurrent_1',
            amount: 35000,
            currency: 'INR',
            status: 'processed',
          },
        },
      },
    });
    const rfndHookRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_rfnd_proc_1')
      .set('X-Razorpay-Signature', signWebhookHmac(refundHookPayload))
      .send(refundHookPayload);
    expect(rfndHookRes.status).toBe(200);

    // MOCK payment rejects gateway refund endpoint
    const mockPayment = await Payment.create({
      targetType: 'SERVICE_ORDER',
      serviceOrderId: new mongoose.Types.ObjectId(),
      buyerId: renter.user._id,
      providerId: owner.user._id,
      serviceId: service._id,
      collegeId: college._id,
      provider: 'MOCK',
      providerEnvironment: 'MOCK',
      providerPaymentId: 'MOCKPAY_NO_GW_REFUND',
      requestFingerprint: 'mock-fp',
      currency: 'INR',
      serviceAmountPaise: 20000,
      totalPayablePaise: 20000,
      status: 'SUCCEEDED',
      paymentMethod: 'MOCK_UPI',
      isDemoSimulation: true,
    });
    const mockRefundAttempt = await request(app)
      .post(`/api/v1/payments/${mockPayment._id}/refunds`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        amountPaise: 10000,
        reasonCategory: 'ADMIN_ADJUSTMENT',
        reasonNote: 'Gateway refund must reject mock payments cleanly.',
      });
    expect(mockRefundAttempt.status).toBe(400);
  });
});
