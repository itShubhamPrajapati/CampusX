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
import { User } from '../src/models/User.js';
import { expireStaleBookings } from '../src/modules/bookings/bookingExpiry.service.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

function futureDateStr(daysFromToday) {
  const now = new Date();
  const future = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysFromToday)
  );
  return future.toISOString().slice(0, 10);
}

async function createStudent({ fullName, email, collegeId, studentId }) {
  const passwordHash = await hashPassword('StrongPassword123');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    studentId,
    department: 'Computer Science',
    academicYear: 'THIRD_YEAR',
    role: 'STUDENT',
    emailVerifiedAt: new Date(),
    verificationStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

async function createListing({ ownerId, collegeId, depositPaise = 50000 }) {
  return RentalItem.create({
    ownerId,
    collegeId,
    title: 'Texas Instruments Scientific Calculator',
    description: 'Programmable graphing calculator approved for engineering exams.',
    category: 'PHOTOGRAPHY',
    brand: 'Texas Instruments',
    condition: 'LIKE_NEW',
    images: [
      {
        url: '/uploads/rentals/calc.jpg',
        publicId: 'rentals/calc.jpg',
        storageProvider: 'local',
        alt: 'Calculator',
      },
    ],
    pricing: { perDayPaise: 5000, perWeekPaise: 25000 },
    depositPaise,
    minRentalDays: 1,
    maxRentalDays: 14,
    pickupLocation: 'Main Block Cafeteria',
    status: 'ACTIVE',
  });
}

describe('Phase 5 Mock Payments, Security Deposit Holds & Append-Only Ledger Suite', () => {
  let college;
  let owner;
  let renter;
  let outsider;
  let item;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      RentalItem.deleteMany({}),
      Booking.deleteMany({}),
      Payment.deleteMany({}),
      DepositHold.deleteMany({}),
      DepositLedgerEntry.collection.deleteMany({}),
    ]);

    college = await College.create({
      name: 'CampusX Demo University',
      emailDomains: ['demo.ac.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });

    owner = await createStudent({
      fullName: 'Aarav Owner',
      email: 'owner@demo.ac.in',
      collegeId: college._id,
      studentId: 'DEM-01',
    });

    renter = await createStudent({
      fullName: 'Riya Renter',
      email: 'renter@demo.ac.in',
      collegeId: college._id,
      studentId: 'DEM-02',
    });

    outsider = await createStudent({
      fullName: 'Karan Outsider',
      email: 'outsider@demo.ac.in',
      collegeId: college._id,
      studentId: 'DEM-03',
    });

    item = await createListing({ ownerId: owner.user._id, collegeId: college._id, depositPaise: 50000 });
  });

  async function createAcceptedBooking(targetItem = item, startOffset = 2, endOffset = 4) {
    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', `req-${startOffset}-${endOffset}-${targetItem._id}`)
      .send({
        itemId: targetItem._id.toString(),
        startDate: futureDateStr(startOffset),
        endDate: futureDateStr(endOffset),
      });

    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.booking.id;

    const acceptRes = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(acceptRes.status).toBe(200);
    return acceptRes.body.data.booking;
  }

  it('initiates idempotent mock checkout using server priceSnapshot, handles FAILED retry, and confirms atomically on SUCCEEDED', async () => {
    const accepted = await createAcceptedBooking();

    // Non-renter blocked from initiating checkout
    const ownerCheckoutRes = await request(app)
      .post(`/api/v1/bookings/${accepted.id}/checkout`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });
    expect(ownerCheckoutRes.status).toBe(403);

    // Renter initiates checkout (attempting to send bogus amount fields is ignored/stripped safely)
    const initRes1 = await request(app)
      .post(`/api/v1/bookings/${accepted.id}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', 'chk-key-1')
      .send({ paymentMethod: 'MOCK_UPI', totalPayablePaise: 1 });

    expect(initRes1.status).toBe(201);
    expect(initRes1.body.data.booking.status).toBe('PAYMENT_PENDING');
    expect(initRes1.body.data.payment.totalPayablePaise).toBe(accepted.priceSnapshot.estimatedTotalPaise);
    expect(initRes1.body.data.payment.depositAmountPaise).toBe(50000);
    expect(initRes1.body.data.payment.isDemoSimulation).toBe(true);

    // Identical Idempotency-Key replay returns same payment without duplicates
    const initReplay = await request(app)
      .post(`/api/v1/bookings/${accepted.id}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', 'chk-key-1')
      .send({ paymentMethod: 'MOCK_UPI' });

    expect(initReplay.status).toBe(200);
    expect(initReplay.body.data.idempotent).toBe(true);
    expect(initReplay.body.data.payment.id).toBe(initRes1.body.data.payment.id);

    // Mismatched payload with same Idempotency-Key returns 409
    const initMismatch = await request(app)
      .post(`/api/v1/bookings/${accepted.id}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', 'chk-key-1')
      .send({ paymentMethod: 'MOCK_CARD' });
    expect(initMismatch.status).toBe(409);

    // FAILED payment marks payment FAILED and reverts booking to ACCEPTED for retry
    const failRes = await request(app)
      .post(`/api/v1/payments/${initRes1.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ outcome: 'FAILED', failureReason: 'Demo card declined' });

    expect(failRes.status).toBe(200);
    expect(failRes.body.data.payment.status).toBe('FAILED');
    expect(failRes.body.data.booking.status).toBe('ACCEPTED');
    expect(failRes.body.data.depositHold).toBeNull();

    // Retry with new checkout attempt and SUCCEED
    const initRes2 = await request(app)
      .post(`/api/v1/bookings/${accepted.id}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .set('Idempotency-Key', 'chk-key-2')
      .send({ paymentMethod: 'MOCK_CARD' });
    expect(initRes2.status).toBe(201);
    const secondPaymentId = initRes2.body.data.payment.id;

    // Non-renter cannot complete payment
    const outsiderComplete = await request(app)
      .post(`/api/v1/payments/${secondPaymentId}/mock-complete`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ outcome: 'SUCCEEDED' });
    expect(outsiderComplete.status).toBe(403);

    // Complete payment as renter
    const successRes = await request(app)
      .post(`/api/v1/payments/${secondPaymentId}/mock-complete`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ outcome: 'SUCCEEDED' });

    expect(successRes.status).toBe(200);
    expect(successRes.body.data.payment.status).toBe('SUCCEEDED');
    expect(successRes.body.data.payment.receiptNumber).toMatch(/^CX-DEMO-/);
    expect(successRes.body.data.booking.status).toBe('CONFIRMED');
    expect(successRes.body.data.booking.holdExpiresAt).toBeNull();
    expect(successRes.body.data.depositHold.status).toBe('HELD');
    expect(successRes.body.data.depositHold.heldAmountPaise).toBe(50000);

    // Safe idempotent replay of completion succeeds without creating a duplicate DepositHold
    const replaySuccess = await request(app)
      .post(`/api/v1/payments/${secondPaymentId}/mock-complete`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ outcome: 'SUCCEEDED' });
    expect(replaySuccess.status).toBe(200);
    expect(replaySuccess.body.data.idempotent).toBe(true);
    expect(await DepositHold.countDocuments({ bookingId: accepted.id })).toBe(1);

    // Verify DepositLedgerEntry is append-only
    await expect(
      DepositLedgerEntry.updateOne({ bookingId: accepted.id }, { $set: { amountPaise: 999 } })
    ).rejects.toThrow(/append-only/i);
    await expect(
      DepositLedgerEntry.deleteOne({ bookingId: accepted.id })
    ).rejects.toThrow(/append-only/i);

    // Verify CONFIRMED booking still blocks overlapping bookings & prevents listing archival!
    const overlapRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${outsider.token}`)
      .set('Idempotency-Key', 'overlap-check-key-1')
      .send({
        itemId: item._id.toString(),
        startDate: futureDateStr(2),
        endDate: futureDateStr(4),
      });
    expect(overlapRes.status).toBe(409);

    const archiveBlocked = await request(app)
      .delete(`/api/v1/rentals/${item._id.toString()}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(archiveBlocked.status).toBe(409);

    // Verify access scoping for deposits & payments
    expect(
      (
        await request(app)
          .get(`/api/v1/deposits/${accepted.id}`)
          .set('Authorization', `Bearer ${outsider.token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/deposits/${accepted.id}/ledger`)
          .set('Authorization', `Bearer ${renter.token}`)
      ).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .get(`/api/v1/payments/${secondPaymentId}`)
          .set('Authorization', `Bearer ${owner.token}`)
      ).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .get(`/api/v1/payments/${secondPaymentId}`)
          .set('Authorization', `Bearer ${outsider.token}`)
      ).status
    ).toBe(403);
  });

  it('supports zero-deposit listings cleanly with NOT_REQUIRED status and DEPOSIT_NOT_REQUIRED ledger entry', async () => {
    const zeroItem = await createListing({
      ownerId: owner.user._id,
      collegeId: college._id,
      depositPaise: 0,
    });
    const accepted = await createAcceptedBooking(zeroItem, 5, 7);

    const initRes = await request(app)
      .post(`/api/v1/bookings/${accepted.id}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ paymentMethod: 'MOCK_WALLET' });
    expect(initRes.status).toBe(201);

    const completeRes = await request(app)
      .post(`/api/v1/payments/${initRes.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ outcome: 'SUCCEEDED' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.depositHold.status).toBe('NOT_REQUIRED');
    expect(completeRes.body.data.depositHold.heldAmountPaise).toBe(0);

    const ledgerRes = await request(app)
      .get(`/api/v1/deposits/${accepted.id}/ledger`)
      .set('Authorization', `Bearer ${renter.token}`);
    expect(ledgerRes.status).toBe(200);
    expect(ledgerRes.body.data.entries).toHaveLength(1);
    expect(ledgerRes.body.data.entries[0].eventType).toBe('DEPOSIT_NOT_REQUIRED');
  });

  it('expires stale PAYMENT_PENDING bookings and marks INITIATED payments EXPIRED without touching CONFIRMED bookings', async () => {
    const accepted1 = await createAcceptedBooking(item, 2, 3);
    const accepted2 = await createAcceptedBooking(item, 5, 6);

    const chk1 = await request(app)
      .post(`/api/v1/bookings/${accepted1.id}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });
    expect(chk1.status).toBe(201);

    const chk2 = await request(app)
      .post(`/api/v1/bookings/${accepted2.id}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });
    await request(app)
      .post(`/api/v1/payments/${chk2.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ outcome: 'SUCCEEDED' });

    // Force accepted1's holdExpiresAt into the past
    const pastTime = new Date(Date.now() - 10 * 60 * 1000);
    await Booking.updateOne({ _id: accepted1.id }, { $set: { holdExpiresAt: pastTime } });

    const sweepResult = await expireStaleBookings({ now: new Date() });
    expect(sweepResult.expiredCount).toBe(1);

    const expiredBooking = await Booking.findById(accepted1.id).lean();
    const expiredPayment = await Payment.findById(chk1.body.data.payment.id).lean();
    const confirmedBooking = await Booking.findById(accepted2.id).lean();

    expect(expiredBooking.status).toBe('EXPIRED');
    expect(expiredPayment.status).toBe('EXPIRED');
    expect(confirmedBooking.status).toBe('CONFIRMED');
  });

  it('rejects mock-complete when MOCK_PAYMENTS_ENABLED is disabled or NODE_ENV is production', async () => {
    const accepted = await createAcceptedBooking(item, 8, 9);
    const chk = await request(app)
      .post(`/api/v1/bookings/${accepted.id}/checkout`)
      .set('Authorization', `Bearer ${renter.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });
    expect(chk.status).toBe(201);

    const prevFlag = process.env.MOCK_PAYMENTS_ENABLED;
    const prevEnv = process.env.NODE_ENV;
    try {
      process.env.MOCK_PAYMENTS_ENABLED = 'false';
      const disabledRes = await request(app)
        .post(`/api/v1/payments/${chk.body.data.payment.id}/mock-complete`)
        .set('Authorization', `Bearer ${renter.token}`)
        .send({ outcome: 'SUCCEEDED' });
      expect(disabledRes.status).toBe(403);
      expect(disabledRes.body.code).toBe('MOCK_PAYMENTS_DISABLED');

      process.env.MOCK_PAYMENTS_ENABLED = 'true';
      process.env.NODE_ENV = 'production';
      const prodRes = await request(app)
        .post(`/api/v1/payments/${chk.body.data.payment.id}/mock-complete`)
        .set('Authorization', `Bearer ${renter.token}`)
        .send({ outcome: 'SUCCEEDED' });
      expect(prodRes.status).toBe(403);
      expect(prodRes.body.code).toBe('MOCK_PAYMENTS_DISABLED');
    } finally {
      process.env.MOCK_PAYMENTS_ENABLED = prevFlag;
      process.env.NODE_ENV = prevEnv;
    }
  });
});
