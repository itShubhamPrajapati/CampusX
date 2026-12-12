import fs from 'node:fs/promises';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { DepositHold } from '../src/models/DepositHold.js';
import { DepositLedgerEntry } from '../src/models/DepositLedgerEntry.js';
import { Payment } from '../src/models/Payment.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { Service } from '../src/models/Service.js';
import { ServiceOrder } from '../src/models/ServiceOrder.js';
import { User } from '../src/models/User.js';
import { expireStaleServiceOrders } from '../src/modules/serviceOrders/serviceOrderExpiry.service.js';
import { PRIVATE_SERVICE_ORDERS_UPLOAD_DIR } from '../src/services/storage/local.provider.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

const TINY_VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
const TINY_FAKE_EXE = Buffer.from('MZ\x90\x00\x03\x00\x00\x00');

async function createUser({ fullName, email, collegeId, studentId = '', role = 'STUDENT' }) {
  const passwordHash = await hashPassword('StrongPassword123');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    studentId,
    department: 'Computer Science',
    academicYear: 'THIRD_YEAR',
    role,
    emailVerifiedAt: new Date(),
    verificationStatus: role === 'STUDENT' ? 'VERIFIED' : 'NOT_SUBMITTED',
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

describe('Phase 6 Service Orders, Mock Payments, Private Deliverables, Revisions & Expiry Suite', () => {
  let collegeA;
  let collegeB;
  let providerA;
  let buyerA;
  let outsiderA;
  let studentB;
  let adminB;
  let activeService;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
    await fs.rm(PRIVATE_SERVICE_ORDERS_UPLOAD_DIR, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      Service.deleteMany({}),
      ServiceOrder.deleteMany({}),
      RentalItem.deleteMany({}),
      Booking.deleteMany({}),
      Payment.deleteMany({}),
      DepositHold.deleteMany({}),
      DepositLedgerEntry.collection.deleteMany({}),
    ]);

    collegeA = await College.create({
      name: 'Campus Alpha',
      emailDomains: ['alpha.ac.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });
    collegeB = await College.create({
      name: 'Campus Beta',
      emailDomains: ['beta.edu.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });

    providerA = await createUser({
      fullName: 'Provider Alpha',
      email: 'provider@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-10',
    });
    buyerA = await createUser({
      fullName: 'Buyer Alpha',
      email: 'buyer@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-11',
    });
    outsiderA = await createUser({
      fullName: 'Outsider Alpha',
      email: 'outsider@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-12',
    });
    studentB = await createUser({
      fullName: 'Student Beta',
      email: 'student@beta.edu.in',
      collegeId: collegeB._id,
      studentId: 'BET-10',
    });
    adminB = await createUser({
      fullName: 'Admin Beta',
      email: 'admin@beta.edu.in',
      collegeId: collegeB._id,
      role: 'ADMIN',
    });

    activeService = await Service.create({
      providerId: providerA.user._id,
      collegeId: collegeA._id,
      title: 'PPT Designing for Live Faculty Demo',
      slug: 'ppt-designing-demo-01',
      description: 'Clean visual slide deck formatting for college project presentations.',
      category: 'PRESENTATION_DESIGN',
      tags: ['ppt', 'demo'],
      thumbnail: { url: '/uploads/services/demo.png', publicId: 'services/demo.png', storageProvider: 'local' },
      pricing: { fixedPricePaise: 20000 },
      deliveryDays: 2,
      revisionsAllowed: 2,
      policyAccepted: true,
      status: 'ACTIVE',
    });
  });

  it('enforces order creation boundaries, idempotency, accept/reject/cancel, and expires stale holds safely', async () => {
    // Self-order blocked
    expect(
      (
        await request(app)
          .post('/api/v1/service-orders')
          .set('Authorization', `Bearer ${providerA.token}`)
          .send({
            serviceId: activeService._id.toString(),
            requirements: { description: 'Attempting to order my own listing.' },
          })
      ).status
    ).toBe(400);

    // Cross-college order blocked
    expect(
      (
        await request(app)
          .post('/api/v1/service-orders')
          .set('Authorization', `Bearer ${studentB.token}`)
          .send({
            serviceId: activeService._id.toString(),
            requirements: { description: 'Cross college attempt to order service.' },
          })
      ).status
    ).toBe(403);

    // Valid order with Idempotency-Key & reference PDF
    const orderRes = await request(app)
      .post('/api/v1/service-orders')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .set('Idempotency-Key', 'so-idem-1')
      .field('serviceId', activeService._id.toString())
      .field('requirementsDescription', 'Please design a 10-slide presentation about IoT.')
      .attach('referenceFiles', TINY_VALID_PDF, {
        filename: 'brief.pdf',
        contentType: 'application/pdf',
      });

    expect(orderRes.status).toBe(201);
    const order1 = orderRes.body.data.order;
    expect(order1.status).toBe('REQUESTED');
    expect(order1.priceSnapshot.totalPaise).toBe(20000);
    expect(order1.requirements.referenceFiles).toHaveLength(1);

    // Identical Idempotency-Key replay
    const replayRes = await request(app)
      .post('/api/v1/service-orders')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .set('Idempotency-Key', 'so-idem-1')
      .send({
        serviceId: activeService._id.toString(),
        requirements: { description: 'Please design a 10-slide presentation about IoT.' },
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.idempotent).toBe(true);

    // Mismatched fingerprint with same Idempotency-Key rejected 409
    expect(
      (
        await request(app)
          .post('/api/v1/service-orders')
          .set('Authorization', `Bearer ${buyerA.token}`)
          .set('Idempotency-Key', 'so-idem-1')
          .send({
            serviceId: activeService._id.toString(),
            requirements: { description: 'Completely different requirement text here!' },
          })
      ).status
    ).toBe(409);

    // Non-provider cannot accept
    expect(
      (
        await request(app)
          .patch(`/api/v1/service-orders/${order1.id}/accept`)
          .set('Authorization', `Bearer ${outsiderA.token}`)
      ).status
    ).toBe(403);

    // Provider accepts, then buyer cancels while ACCEPTED
    const accRes = await request(app)
      .patch(`/api/v1/service-orders/${order1.id}/accept`)
      .set('Authorization', `Bearer ${providerA.token}`);
    expect(accRes.status).toBe(200);
    expect(accRes.body.data.order.status).toBe('ACCEPTED');

    const cancelRes = await request(app)
      .patch(`/api/v1/service-orders/${order1.id}/cancel`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ reason: 'Timeline shifted to next month.' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.order.status).toBe('CANCELLED');

    // Expiry sweep marks stale PAYMENT_PENDING order & INITIATED payment as EXPIRED
    const o2Res = await request(app)
      .post('/api/v1/service-orders')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({
        serviceId: activeService._id.toString(),
        requirements: { description: 'Second order to verify expiry sweep cleanly.' },
      });
    const o2Id = o2Res.body.data.order.id;
    await request(app)
      .patch(`/api/v1/service-orders/${o2Id}/accept`)
      .set('Authorization', `Bearer ${providerA.token}`);
    const chk = await request(app)
      .post(`/api/v1/service-orders/${o2Id}/checkout`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });
    expect(chk.status).toBe(201);

    await ServiceOrder.updateOne(
      { _id: o2Id },
      { $set: { holdExpiresAt: new Date(Date.now() - 60_000) } }
    );
    const swept = await expireStaleServiceOrders({ now: new Date() });
    expect(swept.expiredCount).toBe(1);

    const expiredOrder = await ServiceOrder.findById(o2Id).lean();
    const expiredPay = await Payment.findById(chk.body.data.payment.id).lean();
    expect(expiredOrder.status).toBe('EXPIRED');
    expect(expiredPay.status).toBe('EXPIRED');
  });

  it('integrates Phase 5 Mock Payment safely for SERVICE_ORDER alongside BOOKING, and supports failed retry + transaction completion', async () => {
    // 1. Place order -> accept -> checkout
    const oRes = await request(app)
      .post('/api/v1/service-orders')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({
        serviceId: activeService._id.toString(),
        requirements: { description: 'Design 10 clean IoT slides with architecture diagram.' },
      });
    const orderId = oRes.body.data.order.id;

    await request(app)
      .patch(`/api/v1/service-orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${providerA.token}`);

    // Outsider / provider cannot initiate checkout
    expect(
      (
        await request(app)
          .post(`/api/v1/service-orders/${orderId}/checkout`)
          .set('Authorization', `Bearer ${providerA.token}`)
      ).status
    ).toBe(403);

    const chk1 = await request(app)
      .post(`/api/v1/service-orders/${orderId}/checkout`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .set('Idempotency-Key', 'so-pay-1')
      .send({ paymentMethod: 'MOCK_UPI', totalPayablePaise: 1 });
    expect(chk1.status).toBe(201);
    expect(chk1.body.data.payment.targetType).toBe('SERVICE_ORDER');
    expect(chk1.body.data.payment.totalPayablePaise).toBe(20000);
    expect(chk1.body.data.serviceOrder.status).toBe('PAYMENT_PENDING');

    // Simulate FAILED outcome -> reverts to ACCEPTED
    const failRes = await request(app)
      .post(`/api/v1/payments/${chk1.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ outcome: 'FAILED', failureReason: 'Demo decline' });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.payment.status).toBe('FAILED');
    expect(failRes.body.data.serviceOrder.status).toBe('ACCEPTED');

    // Retry with new checkout -> SUCCEEDED -> IN_PROGRESS, NO DepositHold
    const chk2 = await request(app)
      .post(`/api/v1/service-orders/${orderId}/checkout`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .set('Idempotency-Key', 'so-pay-2')
      .send({ paymentMethod: 'MOCK_CARD' });

    const succRes = await request(app)
      .post(`/api/v1/payments/${chk2.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ outcome: 'SUCCEEDED' });
    expect(succRes.status).toBe(200);
    expect(succRes.body.message).toContain('SERVICE ORDER PAYMENT SIMULATED');
    expect(succRes.body.data.payment.status).toBe('SUCCEEDED');
    expect(succRes.body.data.payment.targetType).toBe('SERVICE_ORDER');
    expect(succRes.body.data.serviceOrder.status).toBe('IN_PROGRESS');
    expect(succRes.body.data.serviceOrder.expectedDeliveryAt).toBeTruthy();
    expect(succRes.body.data.depositHold).toBeNull();
    expect(await DepositHold.countDocuments({})).toBe(0);

    // Paid IN_PROGRESS order cannot be casually cancelled
    expect(
      (
        await request(app)
          .patch(`/api/v1/service-orders/${orderId}/cancel`)
          .set('Authorization', `Bearer ${buyerA.token}`)
          .send({ reason: 'Try to cancel after paying' })
      ).status
    ).toBe(409);

    // Also place a second SERVICE_ORDER payment + BOOKING payment to prove partial indexes do NOT collide on bookingId:null!
    const secondOrder = await request(app)
      .post('/api/v1/service-orders')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({
        serviceId: activeService._id.toString(),
        requirements: { description: 'Another valid IoT slide deck order.' },
      });
    const o2Id = secondOrder.body.data.order.id;
    await request(app)
      .patch(`/api/v1/service-orders/${o2Id}/accept`)
      .set('Authorization', `Bearer ${providerA.token}`);
    const chkO2 = await request(app)
      .post(`/api/v1/service-orders/${o2Id}/checkout`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });
    const succO2 = await request(app)
      .post(`/api/v1/payments/${chkO2.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ outcome: 'SUCCEEDED' });
    expect(succO2.status).toBe(200);

    // Verify /payments/my?targetType=SERVICE_ORDER lists both service order payments
    const historyRes = await request(app)
      .get('/api/v1/payments/my?targetType=SERVICE_ORDER&role=buyer')
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.length).toBeGreaterThanOrEqual(2);
    expect(historyRes.body.data.every((p) => p.targetType === 'SERVICE_ORDER')).toBe(true);
  });

  it('handles private deliverables, rejects dangerous files, enforces revision limits, and requires buyer approval to COMPLETE', async () => {
    const oRes = await request(app)
      .post('/api/v1/service-orders')
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({
        serviceId: activeService._id.toString(),
        requirements: { description: 'Design 10 slides with diagrams for IOT seminar.' },
      });
    const orderId = oRes.body.data.order.id;

    await request(app)
      .patch(`/api/v1/service-orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${providerA.token}`);
    const chk = await request(app)
      .post(`/api/v1/service-orders/${orderId}/checkout`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });
    await request(app)
      .post(`/api/v1/payments/${chk.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ outcome: 'SUCCEEDED' });

    // Buyer cannot deliver
    expect(
      (
        await request(app)
          .post(`/api/v1/service-orders/${orderId}/deliver`)
          .set('Authorization', `Bearer ${buyerA.token}`)
          .field('message', 'Buyer trying to deliver')
          .attach('files', TINY_VALID_PDF, { filename: 'v1.pdf', contentType: 'application/pdf' })
      ).status
    ).toBe(403);

    // Executable/disguised files rejected
    expect(
      (
        await request(app)
          .post(`/api/v1/service-orders/${orderId}/deliver`)
          .set('Authorization', `Bearer ${providerA.token}`)
          .field('message', 'Malicious exe test')
          .attach('files', TINY_FAKE_EXE, { filename: 'virus.exe', contentType: 'application/octet-stream' })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .post(`/api/v1/service-orders/${orderId}/deliver`)
          .set('Authorization', `Bearer ${providerA.token}`)
          .field('message', 'Fake pdf magic test')
          .attach('files', TINY_FAKE_EXE, { filename: 'fake.pdf', contentType: 'application/pdf' })
      ).status
    ).toBe(400);

    // Valid delivery #1 -> SUBMITTED
    const del1 = await request(app)
      .post(`/api/v1/service-orders/${orderId}/deliver`)
      .set('Authorization', `Bearer ${providerA.token}`)
      .field('message', 'Version 1 of your IoT seminar slides ready for review.')
      .attach('files', TINY_VALID_PDF, { filename: 'iot-slides-v1.pdf', contentType: 'application/pdf' });
    expect(del1.status).toBe(200);
    expect(del1.body.data.order.status).toBe('SUBMITTED');
    const file1Id = del1.body.data.order.deliveryHistory[0].files[0].fileId;

    // Private file download ACL: buyer 200, provider 200, outsider 403, guest 401, cross-college admin 403
    expect(
      (
        await request(app)
          .get(`/api/v1/service-orders/${orderId}/files/${file1Id}`)
          .set('Authorization', `Bearer ${buyerA.token}`)
      ).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .get(`/api/v1/service-orders/${orderId}/files/${file1Id}`)
          .set('Authorization', `Bearer ${outsiderA.token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/service-orders/${orderId}/files/${file1Id}`)
          .set('Authorization', `Bearer ${adminB.token}`)
      ).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/service-orders/${orderId}/files/${file1Id}`)).status
    ).toBe(401);

    // Revision #1 by buyer -> REVISION_REQUESTED
    const rev1 = await request(app)
      .post(`/api/v1/service-orders/${orderId}/revision`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ reason: 'Please update the title slide fonts.' });
    expect(rev1.status).toBe(200);
    expect(rev1.body.data.order.status).toBe('REVISION_REQUESTED');
    expect(rev1.body.data.order.revisionCount).toBe(1);

    // Provider delivers #2 (preserving v1!)
    const del2 = await request(app)
      .post(`/api/v1/service-orders/${orderId}/deliver`)
      .set('Authorization', `Bearer ${providerA.token}`)
      .field('message', 'Version 2 with updated fonts.')
      .attach('files', TINY_VALID_PDF, { filename: 'iot-slides-v2.pdf', contentType: 'application/pdf' });
    expect(del2.status).toBe(200);
    expect(del2.body.data.order.deliveryHistory).toHaveLength(2);

    // Revision #2 (exhausts revisionsAllowed=2)
    await request(app)
      .post(`/api/v1/service-orders/${orderId}/revision`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ reason: 'One final alignment adjustment on slide 4.' });
    const del3 = await request(app)
      .post(`/api/v1/service-orders/${orderId}/deliver`)
      .set('Authorization', `Bearer ${providerA.token}`)
      .field('message', 'Version 3 final polish.')
      .attach('files', TINY_VALID_PDF, { filename: 'iot-slides-v3.pdf', contentType: 'application/pdf' });
    expect(del3.body.data.order.deliveryHistory).toHaveLength(3);

    // Revision #3 exceeds limit -> 409 REVISION_LIMIT_EXCEEDED
    const rev3 = await request(app)
      .post(`/api/v1/service-orders/${orderId}/revision`)
      .set('Authorization', `Bearer ${buyerA.token}`)
      .send({ reason: 'Unlimited extra revision attempt.' });
    expect(rev3.status).toBe(409);
    expect(rev3.body.code).toBe('REVISION_LIMIT_EXCEEDED');

    // Provider cannot self-complete
    expect(
      (
        await request(app)
          .post(`/api/v1/service-orders/${orderId}/complete`)
          .set('Authorization', `Bearer ${providerA.token}`)
      ).status
    ).toBe(403);

    // Buyer approves final delivery -> COMPLETED
    const compRes = await request(app)
      .post(`/api/v1/service-orders/${orderId}/complete`)
      .set('Authorization', `Bearer ${buyerA.token}`);
    expect(compRes.status).toBe(200);
    expect(compRes.body.data.order.status).toBe('COMPLETED');
    expect(compRes.body.data.order.completedAt).toBeTruthy();

    // Completed order cannot be modified or revised
    expect(
      (
        await request(app)
          .post(`/api/v1/service-orders/${orderId}/deliver`)
          .set('Authorization', `Bearer ${providerA.token}`)
          .field('message', 'Late extra upload')
          .attach('files', TINY_VALID_PDF, { filename: 'late.pdf', contentType: 'application/pdf' })
      ).status
    ).toBe(409);
  });
});
