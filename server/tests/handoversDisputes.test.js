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
import { Dispute } from '../src/models/Dispute.js';
import { HandoverToken } from '../src/models/HandoverToken.js';
import { Payment } from '../src/models/Payment.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { User } from '../src/models/User.js';
import { PRIVATE_DISPUTES_UPLOAD_DIR } from '../src/services/storage/local.provider.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

const TINY_VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f80f000101010018dd8db10000000049454e44ae426082',
  'hex'
);

function localDateOffsetStr(daysOffset = 0, timeZone = 'Asia/Kolkata') {
  const target = new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(target);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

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

async function createListing(ownerId, collegeId, depositPaise = 40000) {
  return RentalItem.create({
    ownerId,
    collegeId,
    title: 'Nikon Tripod Pro',
    description: 'Sturdy aluminum camera tripod with quick-release head and bag.',
    category: 'PHOTOGRAPHY',
    brand: 'Nikon',
    condition: 'LIKE_NEW',
    images: [
      {
        url: '/uploads/rentals/tripod.jpg',
        publicId: 'rentals/tripod.jpg',
        storageProvider: 'local',
        alt: 'Tripod',
      },
    ],
    pricing: { perDayPaise: 5000, perWeekPaise: 25000 },
    depositPaise,
    minRentalDays: 1,
    maxRentalDays: 14,
    pickupLocation: 'CS Department Reception',
    status: 'ACTIVE',
  });
}

describe('Phase 5 QR Handover, Private Evidence Disputes & Admin Settlement Suite', () => {
  let collegeA;
  let collegeB;
  let ownerA;
  let renterA;
  let outsiderA;
  let adminA;
  let adminB;
  let itemA;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
    await fs.rm(PRIVATE_DISPUTES_UPLOAD_DIR, { recursive: true, force: true });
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
      HandoverToken.deleteMany({}),
      Dispute.deleteMany({}),
    ]);

    collegeA = await College.create({
      name: 'Campus A',
      emailDomains: ['campusa.ac.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });
    collegeB = await College.create({
      name: 'Campus B',
      emailDomains: ['campusb.ac.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });

    ownerA = await createUser({
      fullName: 'Owner A',
      email: 'owner@campusa.ac.in',
      collegeId: collegeA._id,
      studentId: 'CA-01',
    });
    renterA = await createUser({
      fullName: 'Renter A',
      email: 'renter@campusa.ac.in',
      collegeId: collegeA._id,
      studentId: 'CA-02',
    });
    outsiderA = await createUser({
      fullName: 'Outsider A',
      email: 'outsider@campusa.ac.in',
      collegeId: collegeA._id,
      studentId: 'CA-03',
    });
    adminA = await createUser({
      fullName: 'Admin A',
      email: 'admin@campusa.ac.in',
      collegeId: collegeA._id,
      role: 'ADMIN',
    });
    adminB = await createUser({
      fullName: 'Admin B',
      email: 'admin@campusb.ac.in',
      collegeId: collegeB._id,
      role: 'ADMIN',
    });

    itemA = await createListing(ownerA.user._id, collegeA._id, 40000);
  });

  async function createConfirmedBooking(startOffset = 1, endOffset = 3) {
    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA.token}`)
      .set('Idempotency-Key', `hd-bk-${Date.now()}-${Math.random()}`)
      .send({
        itemId: itemA._id.toString(),
        startDate: localDateOffsetStr(startOffset),
        endDate: localDateOffsetStr(endOffset),
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.booking.id;

    await request(app)
      .patch(`/api/v1/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${ownerA.token}`);

    const chk = await request(app)
      .post(`/api/v1/bookings/${bookingId}/checkout`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ paymentMethod: 'MOCK_UPI' });

    const done = await request(app)
      .post(`/api/v1/payments/${chk.body.data.payment.id}/mock-complete`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ outcome: 'SUCCEEDED' });

    expect(done.body.data.booking.status).toBe('CONFIRMED');
    return done.body.data.booking;
  }

  it('completes full QR Pickup & Return flow, stores hashed tokens only, enforces role boundaries, and releases deposit atomically', async () => {
    // Future booking (starts 4 days out) rejects pickup generation until startDate
    const futureBooking = await createConfirmedBooking(4, 6);
    const earlyPickup = await request(app)
      .post(`/api/v1/bookings/${futureBooking.id}/handover/pickup-token`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(earlyPickup.status).toBe(409);

    // Same-day booking (simulate rental startDate arriving today)
    const booking = await createConfirmedBooking(1, 2);
    await Booking.updateOne(
      { _id: booking.id },
      { $set: { startDate: localDateOffsetStr(0) } }
    );

    // Non-owner cannot generate pickup QR
    expect(
      (
        await request(app)
          .post(`/api/v1/bookings/${booking.id}/handover/pickup-token`)
          .set('Authorization', `Bearer ${renterA.token}`)
      ).status
    ).toBe(403);

    // Generate pickup token #1, then supersede with #2
    const p1 = await request(app)
      .post(`/api/v1/bookings/${booking.id}/handover/pickup-token`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(p1.status).toBe(201);

    const p2 = await request(app)
      .post(`/api/v1/bookings/${booking.id}/handover/pickup-token`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(p2.status).toBe(201);

    // Verify DB does NOT contain plaintext raw token
    const storedToken = await HandoverToken.findById(p2.body.data.token.id).select('+tokenHash').lean();
    expect(storedToken.tokenHash).toBeDefined();
    expect(storedToken.tokenHash).not.toBe(p2.body.data.manualCode);

    // Revoked token #1 is rejected
    const revokedConsume = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: p1.body.data.qrPayload });
    expect(revokedConsume.status).toBe(409);

    // Owner cannot consume pickup token
    expect(
      (
        await request(app)
          .post('/api/v1/handovers/pickup/consume')
          .set('Authorization', `Bearer ${ownerA.token}`)
          .send({ code: p2.body.data.qrPayload })
      ).status
    ).toBe(403);

    // Return endpoint rejects PICKUP QR prefix
    expect(
      (
        await request(app)
          .post('/api/v1/handovers/return/consume')
          .set('Authorization', `Bearer ${ownerA.token}`)
          .send({ code: p2.body.data.qrPayload })
      ).status
    ).toBe(400);

    // Renter consumes valid pickup QR -> booking becomes ACTIVE
    const consumePickup = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: p2.body.data.qrPayload });
    expect(consumePickup.status).toBe(200);
    expect(consumePickup.body.data.booking.status).toBe('ACTIVE');

    // Single-use replay rejected
    expect(
      (
        await request(app)
          .post('/api/v1/handovers/pickup/consume')
          .set('Authorization', `Bearer ${renterA.token}`)
          .send({ code: p2.body.data.manualCode })
      ).status
    ).toBe(409);

    // Renter generates Return QR -> RETURN_REQUESTED
    const retGen = await request(app)
      .post(`/api/v1/bookings/${booking.id}/handover/return-token`)
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(retGen.status).toBe(201);
    expect(retGen.body.data.booking.status).toBe('RETURN_REQUESTED');

    // Renter cannot consume return code themselves
    expect(
      (
        await request(app)
          .post('/api/v1/handovers/return/consume')
          .set('Authorization', `Bearer ${renterA.token}`)
          .send({ code: retGen.body.data.manualCode })
      ).status
    ).toBe(403);

    // Owner scans Return QR -> COMPLETED + full REFUNDED DepositHold + DEPOSIT_FULL_REFUND ledger
    const consumeReturn = await request(app)
      .post('/api/v1/handovers/return/consume')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ code: retGen.body.data.manualCode });
    expect(consumeReturn.status).toBe(200);
    expect(consumeReturn.body.data.booking.status).toBe('COMPLETED');
    expect(consumeReturn.body.data.depositHold.status).toBe('REFUNDED');
    expect(consumeReturn.body.data.depositHold.refundedAmountPaise).toBe(40000);
    expect(consumeReturn.body.data.depositHold.forfeitedAmountPaise).toBe(0);

    const ledgerRes = await request(app)
      .get(`/api/v1/deposits/${booking.id}/ledger`)
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(ledgerRes.body.data.entries.map((e) => e.eventType)).toEqual([
      'DEPOSIT_HELD',
      'DEPOSIT_FULL_REFUND',
    ]);
  });

  it('rejects expired QR handover tokens cleanly', async () => {
    const booking = await createConfirmedBooking(1, 2);
    await Booking.updateOne(
      { _id: booking.id },
      { $set: { startDate: localDateOffsetStr(0) } }
    );
    const pickup = await request(app)
      .post(`/api/v1/bookings/${booking.id}/handover/pickup-token`)
      .set('Authorization', `Bearer ${ownerA.token}`);

    await HandoverToken.updateOne(
      { _id: pickup.body.data.token.id },
      { $set: { expiresAt: new Date(Date.now() - 60_000) } }
    );

    const res = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: pickup.body.data.qrPayload });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('HANDOVER_TOKEN_EXPIRED');
  });

  it('manages private dispute evidence access control and atomic admin PARTIAL_REFUND settlement', async () => {
    const booking = await createConfirmedBooking(1, 3);
    await Booking.updateOne(
      { _id: booking.id },
      { $set: { startDate: localDateOffsetStr(0) } }
    );
    const pickup = await request(app)
      .post(`/api/v1/bookings/${booking.id}/handover/pickup-token`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: pickup.body.data.manualCode });

    // Owner generates return? No, renter generates return token first, then owner discovers damage and opens dispute
    const retGen = await request(app)
      .post(`/api/v1/bookings/${booking.id}/handover/return-token`)
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(retGen.status).toBe(201);

    // Owner opens dispute with protected PNG evidence
    const openDisputeRes = await request(app)
      .post(`/api/v1/bookings/${booking.id}/disputes`)
      .set('Authorization', `Bearer ${ownerA.token}`)
      .field('reasonCategory', 'DAMAGE_TO_ITEM')
      .field('title', 'Broken tripod head lock')
      .field('description', 'Quick-release latch was broken on return inspection.')
      .field('requestedDeductionPaise', '15000')
      .attach('evidence', TINY_VALID_PNG, { filename: 'damage.png', contentType: 'image/png' });

    expect(openDisputeRes.status).toBe(201);
    const disputeId = openDisputeRes.body.data.dispute.id;
    const evidenceId = openDisputeRes.body.data.dispute.evidence[0].evidenceId;
    expect(openDisputeRes.body.data.booking.status).toBe('DISPUTED');
    expect(openDisputeRes.body.data.depositHold.status).toBe('WITHHELD_PENDING_REVIEW');

    // Return token was revoked automatically when dispute opened
    const blockedReturn = await request(app)
      .post('/api/v1/handovers/return/consume')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ code: retGen.body.data.manualCode });
    expect(blockedReturn.status).toBe(409);

    // Evidence access control: guest 401, outsider 403, cross-college admin 403, parties & same-college admin 200
    expect(
      (await request(app).get(`/api/v1/disputes/${disputeId}/evidence/${evidenceId}`)).status
    ).toBe(401);
    expect(
      (
        await request(app)
          .get(`/api/v1/disputes/${disputeId}/evidence/${evidenceId}`)
          .set('Authorization', `Bearer ${outsiderA.token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/disputes/${disputeId}/evidence/${evidenceId}`)
          .set('Authorization', `Bearer ${adminB.token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/disputes/${disputeId}/evidence/${evidenceId}`)
          .set('Authorization', `Bearer ${renterA.token}`)
      ).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .get(`/api/v1/disputes/${disputeId}/evidence/${evidenceId}`)
          .set('Authorization', `Bearer ${adminA.token}`)
      ).status
    ).toBe(200);

    // Renter adds counter-response
    const respondRes = await request(app)
      .post(`/api/v1/disputes/${disputeId}/respond`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .field('message', 'Latch was loose at pickup; willing to cover partial repair.');
    expect(respondRes.status).toBe(200);
    expect(respondRes.body.data.dispute.responses).toHaveLength(1);

    // Cross-college admin cannot resolve
    expect(
      (
        await request(app)
          .post(`/api/v1/admin/disputes/${disputeId}/resolve`)
          .set('Authorization', `Bearer ${adminB.token}`)
          .send({
            resolution: 'PARTIAL_REFUND',
            refundAmountPaise: 25000,
            forfeitedAmountPaise: 15000,
            resolutionNote: 'Cross-college attempt',
          })
      ).status
    ).toBe(403);

    // Same-college admin marks UNDER_REVIEW then settles PARTIAL_REFUND atomically
    const reviewRes = await request(app)
      .patch(`/api/v1/admin/disputes/${disputeId}/review`)
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.dispute.status).toBe('UNDER_REVIEW');

    // Invalid partial split sum rejected
    expect(
      (
        await request(app)
          .post(`/api/v1/admin/disputes/${disputeId}/resolve`)
          .set('Authorization', `Bearer ${adminA.token}`)
          .send({
            resolution: 'PARTIAL_REFUND',
            refundAmountPaise: 20000,
            forfeitedAmountPaise: 10000,
            resolutionNote: 'Wrong total sum',
          })
      ).status
    ).toBe(400);

    const resolveRes = await request(app)
      .post(`/api/v1/admin/disputes/${disputeId}/resolve`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        resolution: 'PARTIAL_REFUND',
        refundAmountPaise: 25000,
        forfeitedAmountPaise: 15000,
        resolutionNote: 'Approved ₹150 repair deduction and ₹250 refund to renter.',
      });

    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.dispute.status).toBe('RESOLVED');
    expect(resolveRes.body.data.booking.status).toBe('COMPLETED');
    expect(resolveRes.body.data.depositHold.status).toBe('PARTIALLY_REFUNDED');
    expect(resolveRes.body.data.depositHold.refundedAmountPaise).toBe(25000);
    expect(resolveRes.body.data.depositHold.forfeitedAmountPaise).toBe(15000);

    // Duplicate resolution prevented
    expect(
      (
        await request(app)
          .post(`/api/v1/admin/disputes/${disputeId}/resolve`)
          .set('Authorization', `Bearer ${adminA.token}`)
          .send({
            resolution: 'FULL_REFUND',
            resolutionNote: 'Second resolve attempt',
          })
      ).status
    ).toBe(409);

    // Ledger matches exact lifecycle events
    const ledgerRes = await request(app)
      .get(`/api/v1/deposits/${booking.id}/ledger`)
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(ledgerRes.status).toBe(200);
    expect(ledgerRes.body.data.entries.map((e) => e.eventType)).toEqual([
      'DEPOSIT_HELD',
      'DEPOSIT_DISPUTE_HOLD',
      'DEPOSIT_PARTIAL_REFUND',
      'DEPOSIT_FORFEIT_TO_OWNER',
    ]);
  });

  it('Phase 12: issues unambiguous XXXXX-XXXXX manual codes, normalizes input, blocks wrong user/booking, enforces 5-attempt lockout, prevents concurrency replay & backward-supports QR', async () => {
    const booking1 = await createConfirmedBooking(1, 2);
    const booking2 = await createConfirmedBooking(5, 6);
    await Booking.updateMany(
      { _id: { $in: [booking1.id, booking2.id] } },
      { $set: { startDate: localDateOffsetStr(0) } }
    );

    // Generate pickup token #1 -> short XXXXX-XXXXX manual code without O/0/I/L/1
    const gen1 = await request(app)
      .post(`/api/v1/bookings/${booking1.id}/handover/pickup-token`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(gen1.status).toBe(201);
    expect(gen1.body.data.manualCode).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/);
    expect(gen1.body.data.token.manualCodeExpiresAt).toBeTruthy();

    // DB stores only hashed manual code (never plaintext manualCode)
    const dbTok1 = await HandoverToken.findById(gen1.body.data.token.id)
      .select('+tokenHash +manualCodeHash')
      .lean();
    expect(dbTok1.manualCodeHash).toBeTruthy();
    expect(dbTok1.manualCodeHash).not.toBe(gen1.body.data.manualCode);

    // GET handover status never leaks tokenHash, manualCodeHash, or plaintext manualCode
    const statusRes = await request(app)
      .get(`/api/v1/bookings/${booking1.id}/handover`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(statusRes.status).toBe(200);
    const serialized = JSON.stringify(statusRes.body);
    expect(serialized).not.toContain(gen1.body.data.manualCode);
    expect(serialized).not.toContain(dbTok1.manualCodeHash);
    expect(serialized).not.toContain(dbTok1.tokenHash);

    // Regenerating pickup token invalidates previous manual code
    const gen2 = await request(app)
      .post(`/api/v1/bookings/${booking1.id}/handover/pickup-token`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(gen2.status).toBe(201);
    expect(gen2.body.data.manualCode).not.toBe(gen1.body.data.manualCode);

    // Old regenerated manual code fails cleanly
    const oldTry = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: gen1.body.data.manualCode, bookingId: booking1.id });
    expect(oldTry.status).toBe(400);

    // Wrong user (owner / outsider) cannot consume renter pickup code
    const wrongUserPickup = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${outsiderA.token}`)
      .send({ code: gen2.body.data.manualCode, bookingId: booking1.id });
    expect(wrongUserPickup.status).toBe(403);

    // Wrong bookingId cannot consume token from booking1
    const wrongBookingPickup = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: gen2.body.data.manualCode, bookingId: booking2.id });
    expect(wrongBookingPickup.status).toBe(404);

    // Case-insensitive + whitespace + no-hyphen normalization succeeds for pickup
    const normalizedPickupInput = `  ${gen2.body.data.manualCode.replace('-', '').toLowerCase()}  `;
    const pickupOk = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: normalizedPickupInput, bookingId: booking1.id });
    expect(pickupOk.status).toBe(200);
    expect(pickupOk.body.data.booking.status).toBe('ACTIVE');

    // Generate return token -> renter gets short XXXXX-XXXXX manual return code
    const retGen = await request(app)
      .post(`/api/v1/bookings/${booking1.id}/handover/return-token`)
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(retGen.status).toBe(201);
    const returnManualCode = retGen.body.data.manualCode;
    expect(returnManualCode).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/);

    // Renter cannot confirm their own return!
    const selfReturnRes = await request(app)
      .post('/api/v1/handovers/return/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: returnManualCode, bookingId: booking1.id });
    expect(selfReturnRes.status).toBe(403);
    expect(selfReturnRes.body.code).toBe('NOT_EXPECTED_OWNER');

    // 5 failed manual code attempts permanently lock this manual code (non-rolled-back counter)
    for (let i = 1; i <= 4; i += 1) {
      const badTry = await request(app)
        .post('/api/v1/handovers/return/consume')
        .set('Authorization', `Bearer ${ownerA.token}`)
        .send({ code: 'WRONG-CODE1', bookingId: booking1.id });
      expect(badTry.status).toBe(400);
      expect(badTry.body.code).toBe('INVALID_MANUAL_CODE');
    }
    const fifthFail = await request(app)
      .post('/api/v1/handovers/return/consume')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ code: 'WRONG-CODE2', bookingId: booking1.id });
    expect(fifthFail.status).toBe(429);
    expect(fifthFail.body.code).toBe('MANUAL_CODE_MAX_ATTEMPTS');

    // Even valid old manual code is rejected once locked
    const afterLockTry = await request(app)
      .post('/api/v1/handovers/return/consume')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ code: returnManualCode, bookingId: booking1.id });
    expect(afterLockTry.status).toBe(429);
    expect(afterLockTry.body.code).toBe('MANUAL_CODE_MAX_ATTEMPTS');

    // Regenerate return token -> test expired manual code rejection
    const retGen2 = await request(app)
      .post(`/api/v1/bookings/${booking1.id}/handover/return-token`)
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(retGen2.status).toBe(201);
    await HandoverToken.updateOne(
      { _id: retGen2.body.data.token.id },
      { $set: { manualCodeExpiresAt: new Date(Date.now() - 10_000) } }
    );
    const expiredManualRes = await request(app)
      .post('/api/v1/handovers/return/consume')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ code: retGen2.body.data.manualCode, bookingId: booking1.id });
    expect(expiredManualRes.status).toBe(409);
    expect(expiredManualRes.body.code).toBe('MANUAL_CODE_EXPIRED');

    // Regenerate fresh return token #3 -> concurrent submission allows strictly ONE completion
    const retGen3 = await request(app)
      .post(`/api/v1/bookings/${booking1.id}/handover/return-token`)
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(retGen3.status).toBe(201);

    // Concurrent race on return manual code
    const [raceA, raceB] = await Promise.all([
      request(app)
        .post('/api/v1/handovers/return/consume')
        .set('Authorization', `Bearer ${ownerA.token}`)
        .send({ code: retGen3.body.data.manualCode.toLowerCase(), bookingId: booking1.id }),
      request(app)
        .post('/api/v1/handovers/return/consume')
        .set('Authorization', `Bearer ${ownerA.token}`)
        .send({ code: retGen3.body.data.manualCode.toLowerCase(), bookingId: booking1.id }),
    ]);

    const statuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    // Reuse after consumption fails cleanly
    const replayAfterComplete = await request(app)
      .post('/api/v1/handovers/return/consume')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ code: retGen3.body.data.manualCode, bookingId: booking1.id });
    expect(replayAfterComplete.status).toBe(409);

    // Backward compatibility: legacy token without manualCodeHash still works with QR payload on booking2
    const legacyPickup = await request(app)
      .post(`/api/v1/bookings/${booking2.id}/handover/pickup-token`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(legacyPickup.status).toBe(201);
    await HandoverToken.updateOne(
      { _id: legacyPickup.body.data.token.id },
      { $set: { manualCodeHash: null, manualCodeExpiresAt: null } }
    );
    const legacyManualReject = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: 'ABCDE-FGHJK', bookingId: booking2.id });
    expect(legacyManualReject.status).toBe(400);
    expect(legacyManualReject.body.code).toBe('LEGACY_QR_ONLY_TOKEN');

    const legacyQrSuccess = await request(app)
      .post('/api/v1/handovers/pickup/consume')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ code: legacyPickup.body.data.qrPayload, bookingId: booking2.id });
    expect(legacyQrSuccess.status).toBe(200);
    expect(legacyQrSuccess.body.data.booking.status).toBe('ACTIVE');
  });
});
