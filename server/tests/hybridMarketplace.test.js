import crypto from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { Payment } from '../src/models/Payment.js';
import { PurchaseOrder } from '../src/models/PurchaseOrder.js';
import { Refund } from '../src/models/Refund.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { User } from '../src/models/User.js';
import { expireStalePurchaseOrders } from '../src/modules/purchaseOrders/purchaseOrder.service.js';
import {
  clearPaymentProviderOverrides,
  setPaymentProviderOverride,
} from '../src/modules/payments/providers/paymentProviderFactory.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64'
);

const TEST_KEY_ID = 'rzp_test_campusx_hybrid_001';
const TEST_KEY_SECRET = 'rzp_test_secret_campusx_hybrid_key';
const TEST_WEBHOOK_SECRET = 'rzp_test_webhook_secret_campusx_hybrid';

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

function createFakeRazorpayProvider() {
  let seq = 1;
  const ordersMap = new Map();
  const paymentsMap = new Map();
  const refundsMap = new Map();
  return {
    name: 'RAZORPAY',
    environment: 'TEST',
    getPublicKeyId: () => TEST_KEY_ID,
    async createOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
      const id = `order_hyb_${seq++}`;
      const order = { id, amount: amountPaise, currency, receipt, notes, status: 'created' };
      ordersMap.set(id, order);
      return order;
    },
    async fetchOrder(orderId) {
      return ordersMap.get(orderId) || { id: orderId, status: 'created' };
    },
    async fetchOrderPayments() {
      return { items: [] };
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
    async createRefund({ paymentId, amountPaise }) {
      const id = `rfnd_hyb_${seq++}`;
      const refund = { id, payment_id: paymentId, amount: amountPaise, status: 'processed' };
      refundsMap.set(id, refund);
      return refund;
    },
    async fetchRefund(_paymentId, refundId) {
      return refundsMap.get(refundId) || null;
    },
    seedPayment(entity) {
      paymentsMap.set(entity.id, entity);
      if (entity.status === 'captured' && ordersMap.has(entity.order_id)) {
        ordersMap.set(entity.order_id, { ...ordersMap.get(entity.order_id), status: 'paid' });
      }
    },
  };
}

async function createUserAccount({
  fullName,
  email,
  collegeId,
  role = 'STUDENT',
  studentId = null,
}) {
  const passwordHash = await hashPassword('CampusXStrong123');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    studentId: role === 'STUDENT' ? studentId || `STU-${Math.random().toString(36).slice(2, 7)}` : undefined,
    department: 'Computer Science',
    academicYear: role === 'STUDENT' ? 'THIRD_YEAR' : undefined,
    role,
    emailVerifiedAt: new Date(),
    verificationStatus: role === 'STUDENT' ? 'VERIFIED' : undefined,
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri('campusx_hybrid_test'));
}, 60000);

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
});

afterEach(() => {
  clearPaymentProviderOverrides();
  process.env.PAYMENT_PROVIDER = 'mock';
});

describe('CampusX Hybrid E-Commerce Marketplace Integration Suite', () => {
  let college;
  let seller;
  let buyer;
  let thirdStudent;
  let admin;

  beforeEach(async () => {
    await mongoose.connection.dropDatabase();
    college = await College.create({
      name: 'CampusX Institute of Technology',
      code: 'CXIT',
      emailDomains: ['cxit.edu.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
      storeName: 'CXIT Official College Store',
      storeDescription: 'Official campus notebooks, engineering kits, and authorized rentals.',
    });

    seller = await createUserAccount({
      fullName: 'Aarav Seller',
      email: 'aarav@cxit.edu.in',
      collegeId: college._id,
    });
    buyer = await createUserAccount({
      fullName: 'Diya Buyer',
      email: 'diya@cxit.edu.in',
      collegeId: college._id,
    });
    thirdStudent = await createUserAccount({
      fullName: 'Kabir Peer',
      email: 'kabir@cxit.edu.in',
      collegeId: college._id,
    });
    admin = await createUserAccount({
      fullName: 'Campus Admin User',
      email: 'admin@cxit.edu.in',
      collegeId: college._id,
      role: 'ADMIN',
    });
  });

  it('enforces student listing rules: blocks NEW condition, prohibited items, and requires approval before public listing', async () => {
    // 1. Block prohibited item content
    const prohibitedRes = await request(app)
      .post('/api/v1/marketplace/listings')
      .set('Authorization', `Bearer ${seller.token}`)
      .send({
        title: 'Airgun Pistol Replica for Dorm',
        description: 'A metal airgun replica with accessories used twice on campus.',
        category: 'OTHER',
        listingType: 'SALE',
        condition: 'LIKE_NEW',
        salePricePaise: 50000,
        stockQuantity: 1,
        pickupLocation: 'Main Gate',
      });
    expect(prohibitedRes.status).toBe(400);
    expect(prohibitedRes.body.code).toBe('PROHIBITED_ITEM_REJECTED');

    // 2. Reject NEW condition for student sales
    const newConditionRes = await request(app)
      .post('/api/v1/marketplace/listings')
      .set('Authorization', `Bearer ${seller.token}`)
      .send({
        title: 'Scientific Calculator Sealed Box',
        description: 'Brand new unused Casio calculator in sealed packaging.',
        category: 'ENGINEERING',
        listingType: 'SALE',
        condition: 'NEW',
        salePricePaise: 90000,
        stockQuantity: 1,
        pickupLocation: 'Library Entrance',
      });
    expect(newConditionRes.status).toBe(400);
    expect(newConditionRes.body.code).toBe('INVALID_USED_CONDITION');

    // 3. Create valid used SALE_AND_RENT draft
    const createRes = await request(app)
      .post('/api/v1/marketplace/listings')
      .set('Authorization', `Bearer ${seller.token}`)
      .send({
        title: 'Casio fx-991EX Scientific Calculator',
        description: 'Used one semester, crisp display and original protective slide cover.',
        category: 'ENGINEERING',
        brand: 'Casio',
        listingType: 'SALE_AND_RENT',
        condition: 'LIKE_NEW',
        salePricePaise: 75000,
        pricing: { perDayPaise: 4000, perWeekPaise: 20000 },
        depositPaise: 30000,
        stockQuantity: 2,
        pickupLocation: 'Engineering Block C',
      });
    expect(createRes.status).toBe(201);
    const listingId = createRes.body.data.item.id;
    expect(createRes.body.data.item.sellerType).toBe('STUDENT');
    expect(createRes.body.data.item.moderationStatus).toBe('DRAFT');

    // Cannot submit without image
    const submitNoImg = await request(app)
      .patch(`/api/v1/marketplace/listings/${listingId}/submit`)
      .set('Authorization', `Bearer ${seller.token}`);
    expect(submitNoImg.status).toBe(400);
    expect(submitNoImg.body.code).toBe('LISTING_IMAGES_REQUIRED');

    // Upload image + submit for approval
    const imgRes = await request(app)
      .post(`/api/v1/marketplace/listings/${listingId}/images`)
      .set('Authorization', `Bearer ${seller.token}`)
      .attach('images', TINY_PNG_BUFFER, 'calc.png');
    expect(imgRes.status).toBe(201);

    const submitRes = await request(app)
      .patch(`/api/v1/marketplace/listings/${listingId}/submit`)
      .set('Authorization', `Bearer ${seller.token}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.item.moderationStatus).toBe('PENDING_APPROVAL');

    // Not publicly visible yet while PENDING_APPROVAL
    const hiddenBrowse = await request(app)
      .get('/api/v1/marketplace/products?mode=buy')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(hiddenBrowse.status).toBe(200);
    expect(hiddenBrowse.body.data.items).toHaveLength(0);

    // Admin approves listing -> appears in both buy & rent discovery
    const approveRes = await request(app)
      .patch(`/api/v1/admin/rentals/${listingId}/moderation`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ moderationStatus: 'APPROVED', reason: 'Verified clean academic calculator listing' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.listing.moderationStatus).toBe('APPROVED');
    expect(approveRes.body.data.listing.status).toBe('ACTIVE');

    const buyRes = await request(app)
      .get('/api/v1/marketplace/products?mode=buy')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(buyRes.status).toBe(200);
    expect(buyRes.body.data.items).toHaveLength(1);
    expect(buyRes.body.data.items[0].id).toBe(listingId);
  });

  it('prevents students from accessing Official College Store Admin endpoints and hides Admin PII on public store products', async () => {
    const forbiddenStoreCreate = await request(app)
      .post('/api/v1/admin/college-store/products')
      .set('Authorization', `Bearer ${seller.token}`)
      .send({
        title: 'Fake Student Store Item',
        description: 'Attempting privilege escalation to college store endpoint.',
        category: 'MERCHANDISE',
        listingType: 'SALE',
        condition: 'NEW',
        salePricePaise: 50000,
        stockQuantity: 5,
        pickupLocation: 'Admin Office',
      });
    expect(forbiddenStoreCreate.status).toBe(403);

    // Admin creates & publishes an Official College Store product
    const createStore = await request(app)
      .post('/api/v1/admin/college-store/products')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'CXIT Engineering Lab Coat',
        description: 'Official heavyweight cotton white lab coat with college crest.',
        category: 'LABORATORY',
        listingType: 'SALE',
        condition: 'NEW',
        salePricePaise: 59900,
        stockQuantity: 5,
        lowStockThreshold: 2,
        pickupLocation: 'College Store Counter',
      });
    expect(createStore.status).toBe(201);
    const storeItemId = createStore.body.data.item.id;

    await request(app)
      .post(`/api/v1/admin/college-store/products/${storeItemId}/images`)
      .set('Authorization', `Bearer ${admin.token}`)
      .attach('images', TINY_PNG_BUFFER, 'coat.png')
      .expect(201);

    await request(app)
      .patch(`/api/v1/admin/college-store/products/${storeItemId}/publish`)
      .set('Authorization', `Bearer ${admin.token}`)
      .expect(200);

    const storeCatalog = await request(app)
      .get('/api/v1/college-store/products')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(storeCatalog.status).toBe(200);
    expect(storeCatalog.body.data.items).toHaveLength(1);
    const publicStoreItem = storeCatalog.body.data.items[0];
    expect(publicStoreItem.sellerType).toBe('COLLEGE');
    // Must mask individual admin PII under Official Store identity
    expect(publicStoreItem.owner?.fullName).toBe('CXIT Official College Store');
    expect(publicStoreItem.owner?.fullName).not.toContain('Campus Admin User');
  });

  it('prevents overselling under concurrent purchase attempts, honors Idempotency-Key, and handles cancellation + expiry', async () => {
    const item = await RentalItem.create({
      ownerId: seller.user._id,
      collegeId: college._id,
      sellerType: 'STUDENT',
      listingType: 'SALE',
      moderationStatus: 'APPROVED',
      status: 'ACTIVE',
      title: 'Raspberry Pi 4 Starter Kit',
      description: 'Raspberry Pi 4 4GB board with heatsink case and USB-C power adapter.',
      category: 'ELECTRONICS',
      condition: 'LIKE_NEW',
      salePricePaise: 320000,
      stockQuantity: 1,
      availableQuantity: 1,
      reservedQuantity: 0,
      soldQuantity: 0,
      pickupLocation: 'CS Lab Corridor',
      images: [{ url: '/uploads/rentals/pi.png', publicId: 'pi.png', storageProvider: 'local' }],
    });

    // Self-purchase must be blocked
    const selfRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Authorization', `Bearer ${seller.token}`)
      .set('Idempotency-Key', 'self-purchase-key-1')
      .send({ listingId: item._id.toString(), quantity: 1 });
    expect(selfRes.status).toBe(400);
    expect(selfRes.body.code).toBe('SELF_PURCHASE_NOT_ALLOWED');

    // Concurrent race for stock = 1
    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/v1/purchase-orders')
        .set('Authorization', `Bearer ${buyer.token}`)
        .set('Idempotency-Key', 'race-buyer-key-1')
        .send({ listingId: item._id.toString(), quantity: 1 }),
      request(app)
        .post('/api/v1/purchase-orders')
        .set('Authorization', `Bearer ${thirdStudent.token}`)
        .set('Idempotency-Key', 'race-third-key-1')
        .send({ listingId: item._id.toString(), quantity: 1 }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);

    const freshItemAfterRace = await RentalItem.findById(item._id);
    expect(freshItemAfterRace.availableQuantity).toBe(0);
    expect(freshItemAfterRace.reservedQuantity).toBe(1);

    // Same buyer replays Idempotency-Key -> gets exact same order cleanly
    const winningBuyer = resA.status === 201 ? buyer : thirdStudent;
    const winningKey = resA.status === 201 ? 'race-buyer-key-1' : 'race-third-key-1';
    const winningOrderId = resA.status === 201 ? resA.body.data.order.id : resB.body.data.order.id;

    const replayRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Authorization', `Bearer ${winningBuyer.token}`)
      .set('Idempotency-Key', winningKey)
      .send({ listingId: item._id.toString(), quantity: 1 });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.idempotentReplay).toBe(true);
    expect(replayRes.body.data.order.id).toBe(winningOrderId);

    // Cancel unpaid order -> restores stock to availableQuantity = 1
    const cancelUnpaid = await request(app)
      .post(`/api/v1/purchase-orders/${winningOrderId}/cancel`)
      .set('Authorization', `Bearer ${winningBuyer.token}`)
      .send({ reason: 'Changed my mind before paying' });
    expect(cancelUnpaid.status).toBe(200);
    expect(cancelUnpaid.body.data.order.orderStatus).toBe('CANCELLED');

    const restoredItem = await RentalItem.findById(item._id);
    expect(restoredItem.availableQuantity).toBe(1);
    expect(restoredItem.reservedQuantity).toBe(0);

    // New order reserved, simulate expired window -> expireStalePurchaseOrders releases stock
    const expireOrderRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .set('Idempotency-Key', 'expire-order-key-1')
      .send({ listingId: item._id.toString(), quantity: 1 });
    expect(expireOrderRes.status).toBe(201);
    const expireOrderId = expireOrderRes.body.data.order.id;

    await PurchaseOrder.updateOne(
      { _id: expireOrderId },
      { $set: { reservationExpiresAt: new Date(Date.now() - 60000) } }
    );
    const expJobResult = await expireStalePurchaseOrders();
    expect(expJobResult.expiredCount).toBe(1);

    const afterExpireOrder = await PurchaseOrder.findById(expireOrderId);
    expect(afterExpireOrder.orderStatus).toBe('CANCELLED');
    expect(afterExpireOrder.paymentStatus).toBe('EXPIRED');
    const afterExpireItem = await RentalItem.findById(item._id);
    expect(afterExpireItem.availableQuantity).toBe(1);
    expect(afterExpireItem.reservedQuantity).toBe(0);
  });

  it('completes Mock + Razorpay Test Mode purchase payments, chat, review, and full refund + inventory restoration', async () => {
    const storeItem = await RentalItem.create({
      ownerId: admin.user._id,
      createdBy: admin.user._id,
      collegeId: college._id,
      sellerType: 'COLLEGE',
      listingType: 'SALE',
      moderationStatus: 'APPROVED',
      status: 'ACTIVE',
      title: 'Official Campus Hoodie',
      description: 'Premium 360GSM fleece official college hoodie in monochrome black.',
      category: 'MERCHANDISE',
      condition: 'NEW',
      salePricePaise: 129900,
      stockQuantity: 4,
      availableQuantity: 4,
      reservedQuantity: 0,
      soldQuantity: 0,
      pickupLocation: 'College Store Counter',
      images: [{ url: '/uploads/rentals/hoodie.png', publicId: 'hoodie.png', storageProvider: 'local' }],
    });

    // Place order via Mock first (failed -> retry -> succeed -> complete -> review)
    const poRes1 = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .set('Idempotency-Key', 'store-mock-order-1')
      .send({ listingId: storeItem._id.toString(), quantity: 2 });
    expect(poRes1.status).toBe(201);
    const po1Id = poRes1.body.data.order.id;
    expect(poRes1.body.data.order.totalPaise).toBe(259800);

    const mockInit1 = await request(app)
      .post(`/api/v1/purchase-orders/${po1Id}/checkout`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });
    expect(mockInit1.status).toBe(201);
    const pmt1Id = mockInit1.body.data.payment.id;

    // Simulate payment failure -> reservation stays intact
    const mockFail = await request(app)
      .post(`/api/v1/payments/${pmt1Id}/mock-complete`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ outcome: 'FAILED', failureReason: 'Insufficient demo funds' });
    expect(mockFail.status).toBe(200);
    expect(mockFail.body.data.payment.status).toBe('FAILED');
    expect(mockFail.body.data.purchaseOrder.orderStatus).toBe('PENDING_PAYMENT');

    // Retry checkout and succeed
    const mockInit2 = await request(app)
      .post(`/api/v1/purchase-orders/${po1Id}/checkout`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ paymentMethod: 'MOCK_CARD' });
    expect(mockInit2.status).toBe(201);
    const pmt2Id = mockInit2.body.data.payment.id;

    const mockSuccess = await request(app)
      .post(`/api/v1/payments/${pmt2Id}/mock-complete`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ outcome: 'SUCCEEDED' });
    expect(mockSuccess.status).toBe(200);
    expect(mockSuccess.body.data.payment.status).toBe('SUCCEEDED');
    expect(mockSuccess.body.data.purchaseOrder.orderStatus).toBe('CONFIRMED');
    expect(mockSuccess.body.data.purchaseOrder.paymentStatus).toBe('PAID');

    const itemAfterSale = await RentalItem.findById(storeItem._id);
    expect(itemAfterSale.availableQuantity).toBe(2);
    expect(itemAfterSale.reservedQuantity).toBe(0);
    expect(itemAfterSale.soldQuantity).toBe(2);

    // Admin advances store order -> PREPARING -> READY_FOR_PICKUP -> Buyer confirms COMPLETED
    await request(app)
      .patch(`/api/v1/admin/college-store/orders/${po1Id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'PREPARING' })
      .expect(200);
    await request(app)
      .patch(`/api/v1/admin/college-store/orders/${po1Id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'READY_FOR_PICKUP' })
      .expect(200);
    const completeRes = await request(app)
      .patch(`/api/v1/purchase-orders/${po1Id}/status`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ status: 'COMPLETED' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.order.orderStatus).toBe('COMPLETED');

    // Chat on PurchaseOrder
    const chatRes = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ contextType: 'PURCHASE_ORDER', purchaseOrderId: po1Id });
    expect(chatRes.status).toBe(201);
    expect(chatRes.body.data.conversation.purchaseOrder.id).toBe(po1Id);

    // Review on completed PurchaseOrder
    const revRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({
        targetType: 'PURCHASE_ORDER',
        purchaseOrderId: po1Id,
        rating: 5,
        comment: 'Crisp print quality and fast counter pickup.',
      });
    expect(revRes.status).toBe(201);

    // Now test Razorpay Test Mode flow + Webhook + Paid Cancellation Refund
    const fakeRzp = createFakeRazorpayProvider();
    process.env.PAYMENT_PROVIDER = 'razorpay';
    process.env.RAZORPAY_MODE = 'test';
    process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
    setPaymentProviderOverride('RAZORPAY', fakeRzp);

    const poRes2 = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Authorization', `Bearer ${thirdStudent.token}`)
      .set('Idempotency-Key', 'store-rzp-order-1')
      .send({ listingId: storeItem._id.toString(), quantity: 1 });
    expect(poRes2.status).toBe(201);
    const po2Id = poRes2.body.data.order.id;

    const rzpInit = await request(app)
      .post(`/api/v1/purchase-orders/${po2Id}/checkout`)
      .set('Authorization', `Bearer ${thirdStudent.token}`)
      .send({});
    expect(rzpInit.status).toBe(201);
    const rzpOrderId = rzpInit.body.data.checkout.orderId;
    const gwPaymentId = 'pay_hyb_test_001';
    fakeRzp.seedPayment({
      id: gwPaymentId,
      order_id: rzpOrderId,
      amount: 129900,
      currency: 'INR',
      status: 'captured',
      method: 'upi',
    });

    const sig = signCheckoutHmac(rzpOrderId, gwPaymentId);
    const rzpVerify = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${thirdStudent.token}`)
      .send({
        razorpay_order_id: rzpOrderId,
        razorpay_payment_id: gwPaymentId,
        razorpay_signature: sig,
      });
    expect(rzpVerify.status).toBe(200);
    expect(rzpVerify.body.data.captured).toBe(true);
    expect(rzpVerify.body.data.purchaseOrder.orderStatus).toBe('CONFIRMED');

    // Duplicate webhook capture is idempotent
    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      event_id: 'evt_hyb_001',
      payload: {
        payment: {
          entity: {
            id: gwPaymentId,
            order_id: rzpOrderId,
            amount: 129900,
            currency: 'INR',
            status: 'captured',
            method: 'upi',
          },
        },
      },
    });
    const whRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('x-razorpay-signature', signWebhookHmac(webhookPayload))
      .set('x-razorpay-event-id', 'evt_hyb_001')
      .set('Content-Type', 'application/json')
      .send(webhookPayload);
    expect(whRes.status).toBe(200);

    // Cancel paid order -> triggers Razorpay refund + restores availableQuantity
    const cancelPaidRes = await request(app)
      .post(`/api/v1/purchase-orders/${po2Id}/cancel`)
      .set('Authorization', `Bearer ${thirdStudent.token}`)
      .send({ reason: 'Wrong size ordered' });
    expect(cancelPaidRes.status).toBe(200);
    expect(cancelPaidRes.body.data.order.orderStatus).toBe('REFUNDED');
    expect(cancelPaidRes.body.data.refund.status).toBe('PROCESSED');

    const finalStock = await RentalItem.findById(storeItem._id);
    expect(finalStock.availableQuantity).toBe(2); // 4 initial - 2 sold from po1, po2 restored!
    const pmtDoc = await Payment.findOne({ purchaseOrderId: po2Id });
    expect(pmtDoc.status).toBe('REFUNDED');
    const refundDoc = await Refund.findOne({ purchaseOrderId: po2Id });
    expect(refundDoc.status).toBe('PROCESSED');
  });

  it('supports Official College Store rentals (Booking + Admin Accept + Pickup QR) and blocks SALE-only booking', async () => {
    const saleOnly = await RentalItem.create({
      ownerId: seller.user._id,
      collegeId: college._id,
      sellerType: 'STUDENT',
      listingType: 'SALE',
      moderationStatus: 'APPROVED',
      status: 'ACTIVE',
      title: 'Organic Chemistry Textbook',
      description: 'Clean hardcover organic chemistry reference textbook.',
      category: 'ACADEMIC',
      condition: 'GOOD',
      salePricePaise: 45000,
      stockQuantity: 1,
      pickupLocation: 'Library Desk',
      images: [{ url: '/uploads/rentals/book.png', publicId: 'book.png', storageProvider: 'local' }],
    });

    const startDate = futureDateStr(0);
    const endDate = futureDateStr(3);

    // Attempting to book a SALE-only item must fail
    const badBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${buyer.token}`)
      .set('Idempotency-Key', 'bad-sale-booking-1')
      .send({ itemId: saleOnly._id.toString(), startDate, endDate });
    expect(badBooking.status).toBe(400);
    expect(badBooking.body.code).toBe('LISTING_NOT_RENTABLE');

    // College Store rental item
    const storeRental = await RentalItem.create({
      ownerId: admin.user._id,
      createdBy: admin.user._id,
      collegeId: college._id,
      sellerType: 'COLLEGE',
      listingType: 'RENT',
      moderationStatus: 'APPROVED',
      status: 'ACTIVE',
      title: 'College Store Arduino Mega Kit',
      description: 'Authorized official Arduino Mega kit with sensors and breadboard.',
      category: 'ENGINEERING',
      condition: 'NEW',
      pricing: { perDayPaise: 15000, perWeekPaise: 70000 },
      depositPaise: 100000,
      stockQuantity: 1,
      pickupLocation: 'College Store Counter',
      images: [{ url: '/uploads/rentals/arduino.png', publicId: 'ard.png', storageProvider: 'local' }],
    });

    const bookRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${buyer.token}`)
      .set('Idempotency-Key', 'store-rental-booking-1')
      .send({ itemId: storeRental._id.toString(), startDate, endDate });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.data.booking.id;
    expect(bookRes.body.data.booking.sellerType).toBe('COLLEGE');

    // Admin accepts College Store rental booking
    const acceptRes = await request(app)
      .patch(`/api/v1/admin/college-store/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.booking.status).toBe('ACCEPTED');

    // Student completes mock checkout
    const initChk = await request(app)
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });
    expect(initChk.status).toBe(201);
    await request(app)
      .post(`/api/v1/payments/${initChk.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ outcome: 'SUCCEEDED' })
      .expect(200);

    // Admin generates pickup QR code for College Store rental
    const qrRes = await request(app)
      .post(`/api/v1/admin/college-store/bookings/${bookingId}/handover/pickup-token`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(qrRes.status).toBe(201);
    expect(qrRes.body.data.manualCode).toBeTruthy();

    // Buyer consumes pickup code -> ACTIVE
    const pickupConsume = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ bookingId, code: qrRes.body.data.manualCode });
    expect(pickupConsume.status).toBe(200);
    expect(pickupConsume.body.data.booking.status).toBe('ACTIVE');

    const bookingDoc = await Booking.findById(bookingId);
    expect(bookingDoc.status).toBe('ACTIVE');
  });

  it('includes PurchaseOrders in DPDP export and blocks account erasure while a purchase order is open', async () => {
    const product = await RentalItem.create({
      ownerId: seller.user._id,
      collegeId: college._id,
      sellerType: 'STUDENT',
      listingType: 'SALE',
      moderationStatus: 'APPROVED',
      status: 'ACTIVE',
      title: 'Engineering Drafter Set',
      description: 'Mini drafter in carrying case for engineering drawing labs.',
      category: 'ENGINEERING',
      condition: 'GOOD',
      salePricePaise: 40000,
      stockQuantity: 1,
      pickupLocation: 'Mechanical Porch',
      images: [{ url: '/uploads/rentals/drafter.png', publicId: 'draft.png', storageProvider: 'local' }],
    });

    const poRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .set('Idempotency-Key', 'dpdp-export-order-1')
      .send({ listingId: product._id.toString(), quantity: 1 });
    expect(poRes.status).toBe(201);

    // DPDP export includes purchaseOrders
    const exportRes = await request(app)
      .get('/api/v1/privacy/export')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(exportRes.status).toBe(200);
    expect(Array.isArray(exportRes.body.data.exportData.marketplace.purchaseOrders)).toBe(true);
    expect(exportRes.body.data.exportData.marketplace.purchaseOrders).toHaveLength(1);

    // Privacy overview erasureEligibility reflects openPurchaseOrdersCount === 1
    const overviewRes = await request(app)
      .get('/api/v1/privacy/overview')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.erasureEligibility.eligible).toBe(false);
    expect(overviewRes.body.data.erasureEligibility.openPurchaseOrdersCount).toBe(1);
  });

  it('enforces authorization, single-college isolation, excess stock guards, invalid webhook HMAC rejection, and DPDP consent withdrawal', async () => {
    // 1. Unverified student blocked (403)
    const unverifiedUser = await User.create({
      fullName: 'Pending Student',
      email: 'pending@cxit.edu.in',
      passwordHash: await hashPassword('CampusXStrong123'),
      collegeId: college._id,
      studentId: 'STU-PEND-1',
      department: 'IT',
      academicYear: 'FIRST_YEAR',
      role: 'STUDENT',
      emailVerifiedAt: new Date(),
      verificationStatus: 'PENDING_VERIFICATION',
      accountStatus: 'ACTIVE',
    });
    const unverifiedToken = signAccessToken(unverifiedUser);

    const unverifiedCreate = await request(app)
      .post('/api/v1/marketplace/listings')
      .set('Authorization', `Bearer ${unverifiedToken}`)
      .send({
        title: 'Used Keyboard Wireless',
        description: 'Compact wireless keyboard in good working condition.',
        category: 'ELECTRONICS',
        listingType: 'SALE',
        condition: 'GOOD',
        salePricePaise: 45000,
        stockQuantity: 1,
        pickupLocation: 'Canteen',
      });
    expect(unverifiedCreate.status).toBe(403);

    // 2. Another college isolation
    const otherCollege = await College.create({
      name: 'Other Tech University',
      code: 'OTU',
      emailDomains: ['otu.edu.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });
    const outsider = await createUserAccount({
      fullName: 'Outsider Student',
      email: 'outsider@otu.edu.in',
      collegeId: otherCollege._id,
    });

    const activeProduct = await RentalItem.create({
      ownerId: seller.user._id,
      collegeId: college._id,
      sellerType: 'STUDENT',
      listingType: 'SALE',
      moderationStatus: 'APPROVED',
      status: 'ACTIVE',
      title: 'Mechanical Pencil Set 0.5mm',
      description: 'Drafting pencils with spare lead refills in neat pouch.',
      category: 'ENGINEERING',
      condition: 'LIKE_NEW',
      salePricePaise: 25000,
      stockQuantity: 2,
      availableQuantity: 2,
      pickupLocation: 'Block A',
      images: [{ url: '/uploads/rentals/pencil.png', publicId: 'pencil.png', storageProvider: 'local' }],
    });

    // Forged sellerType / collegeId cannot elevate student listing to COLLEGE
    const forgedCreate = await request(app)
      .post('/api/v1/marketplace/listings')
      .set('Authorization', `Bearer ${seller.token}`)
      .send({
        title: 'Used USB Hub 4-Port',
        description: 'Working USB 3.0 hub used for campus lab sessions.',
        category: 'ELECTRONICS',
        listingType: 'SALE',
        condition: 'GOOD',
        salePricePaise: 30000,
        stockQuantity: 1,
        pickupLocation: 'CS Block',
        sellerType: 'COLLEGE',
        collegeId: otherCollege._id.toString(),
      });
    expect(forgedCreate.status).toBe(201);
    expect(forgedCreate.body.data.item.sellerType).toBe('STUDENT');
    expect(String(forgedCreate.body.data.item.collegeId)).toBe(college._id.toString());

    // Non-owner edit blocked (403)
    const nonOwnerEdit = await request(app)
      .patch(`/api/v1/marketplace/listings/${activeProduct._id}`)
      .set('Authorization', `Bearer ${thirdStudent.token}`)
      .send({ title: 'Tampered Title Attempt' });
    expect(nonOwnerEdit.status).toBe(403);

    // Cross-college product access blocked
    const crossCollegePurchase = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Authorization', `Bearer ${outsider.token}`)
      .set('Idempotency-Key', 'cross-college-attempt-1')
      .send({ listingId: activeProduct._id.toString(), quantity: 1 });
    expect([403, 404]).toContain(crossCollegePurchase.status);

    // Excess quantity fails atomically (409) and preserves stockQuantity=2
    const excessQtyRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .set('Idempotency-Key', 'excess-qty-attempt-1')
      .send({ listingId: activeProduct._id.toString(), quantity: 5 });
    expect(excessQtyRes.status).toBe(409);

    const untouchedProduct = await RentalItem.findById(activeProduct._id);
    expect(untouchedProduct.availableQuantity).toBe(2);

    // Invalid Razorpay webhook HMAC rejected (401)
    const fakeProvider = createFakeRazorpayProvider();
    setPaymentProviderOverride(fakeProvider);
    process.env.PAYMENT_PROVIDER = 'razorpay';
    const invalidWebhook = await request(app)
      .post('/api/v1/payments/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'deadbeef_invalid_sig')
      .send(JSON.stringify({ event: 'payment.captured', payload: {} }));
    expect(invalidWebhook.status).toBe(401);
    process.env.PAYMENT_PROVIDER = 'mock';

    // Withdraw MARKETPLACE_LISTINGS_AND_TRANSACTIONS consent blocks new purchase order (403)
    const withdrawRes = await request(app)
      .post('/api/v1/privacy/consents/withdraw')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({
        purposeKey: 'MARKETPLACE_LISTINGS_AND_TRANSACTIONS',
        reason: 'Testing marketplace block',
      });
    expect(withdrawRes.status).toBe(200);

    const consentBlockedOrder = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Authorization', `Bearer ${buyer.token}`)
      .set('Idempotency-Key', 'consent-withdrawn-attempt-1')
      .send({ listingId: activeProduct._id.toString(), quantity: 1 });
    expect(consentBlockedOrder.status).toBe(403);
    expect(consentBlockedOrder.body.code).toBe('CONSENT_WITHDRAWN_OR_REQUIRED');
  });
});
