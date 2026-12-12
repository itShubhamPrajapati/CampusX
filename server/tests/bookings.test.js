import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { User } from '../src/models/User.js';
import { expireStaleBookings } from '../src/modules/bookings/bookingExpiry.service.js';
import { calculateBookingPrice } from '../src/modules/bookings/pricing.service.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';
import {
  calculateRentalDays,
  localDateToUtcMidnight,
  parseDateOnlyString,
  utcDateToLocalDateString,
  validateBookingDateRange,
} from '../src/utils/dateHelpers.js';

let replSet;

function futureDateStr(daysFromToday) {
  const now = new Date();
  const future = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysFromToday));
  return future.toISOString().slice(0, 10);
}

async function createStudent({
  fullName,
  email,
  collegeId,
  studentId,
  verificationStatus = 'VERIFIED',
  emailVerifiedAt = new Date(),
}) {
  const passwordHash = await hashPassword('StrongPassword123');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    studentId,
    department: 'Computer Science',
    academicYear: 'SECOND_YEAR',
    role: 'STUDENT',
    emailVerifiedAt,
    verificationStatus,
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

async function createActiveListing({ ownerId, collegeId, overrides = {} }) {
  return RentalItem.create({
    ownerId,
    collegeId,
    title: 'Canon EOS 1500D DSLR Kit',
    description: 'Clean DSLR camera kit with 18-55mm lens, battery, and carry bag.',
    category: 'PHOTOGRAPHY',
    brand: 'Canon',
    condition: 'LIKE_NEW',
    images: [
      {
        url: '/uploads/rentals/camera.jpg',
        publicId: 'rentals/camera.jpg',
        storageProvider: 'local',
        alt: 'Camera',
      },
    ],
    pricing: {
      perDayPaise: 5000,
      perWeekPaise: 25000,
    },
    depositPaise: 50000,
    minRentalDays: 2,
    maxRentalDays: 14,
    pickupLocation: 'Central Library Desk',
    status: 'ACTIVE',
    ...overrides,
  });
}

describe('Phase 4 Booking Date Utilities & Pricing Unit Tests', () => {
  it('validates YYYY-MM-DD dates, rejects invalid/past dates, converts Asia/Kolkata cleanly across month & year boundaries', () => {
    expect(parseDateOnlyString('2026-12-10').dateStr).toBe('2026-12-10');
    expect(() => parseDateOnlyString('2026-02-30')).toThrow();
    expect(() => parseDateOnlyString('2026-13-01')).toThrow();
    expect(() => parseDateOnlyString('10-12-2026')).toThrow();

    // Asia/Kolkata midnight -> 18:30 UTC of previous UTC day, round-trips without 1-day shift
    const utcMidnight = localDateToUtcMidnight('2026-12-10', 'Asia/Kolkata');
    expect(utcMidnight.toISOString()).toBe('2026-12-09T18:30:00.000Z');
    expect(utcDateToLocalDateString(utcMidnight, 'Asia/Kolkata')).toBe('2026-12-10');

    // Month and year boundaries
    expect(calculateRentalDays('2026-12-30', '2027-01-03')).toBe(4);
    expect(calculateRentalDays('2026-12-31', '2027-01-01')).toBe(1);

    // Past date, same date, start after end
    expect(() =>
      validateBookingDateRange({
        startDate: '2020-01-01',
        endDate: '2020-01-05',
        timeZone: 'Asia/Kolkata',
      })
    ).toThrow(/past/i);

    const d1 = futureDateStr(5);
    expect(() =>
      validateBookingDateRange({ startDate: d1, endDate: d1, timeZone: 'Asia/Kolkata' })
    ).toThrow(/after/i);

    expect(() =>
      validateBookingDateRange({
        startDate: futureDateStr(10),
        endDate: futureDateStr(6),
        timeZone: 'Asia/Kolkata',
      })
    ).toThrow(/after/i);
  });

  it('calculates daily, weekly, mixed weekly+daily pricing, deposits, and rejects invalid/overflow prices', () => {
    const dailyOnly = calculateBookingPrice({
      perDayPaise: 5000,
      perWeekPaise: null,
      depositPaise: 50000,
      rentalDays: 5,
    });
    expect(dailyOnly.rentalTotalPaise).toBe(25000);
    expect(dailyOnly.estimatedTotalPaise).toBe(75000);
    expect(dailyOnly.pricingMethod).toBe('DAILY');

    const weeklyOptimized = calculateBookingPrice({
      perDayPaise: 5000,
      perWeekPaise: 25000,
      depositPaise: 50000,
      rentalDays: 7,
    });
    expect(weeklyOptimized.rentalTotalPaise).toBe(25000);
    expect(weeklyOptimized.estimatedTotalPaise).toBe(75000);
    expect(weeklyOptimized.pricingMethod).toBe('WEEKLY');

    const mixed = calculateBookingPrice({
      perDayPaise: 5000,
      perWeekPaise: 25000,
      depositPaise: 50000,
      rentalDays: 9,
    });
    expect(mixed.rentalTotalPaise).toBe(35000);
    expect(mixed.estimatedTotalPaise).toBe(85000);
    expect(mixed.pricingMethod).toBe('WEEKLY_PLUS_DAILY');

    expect(() =>
      calculateBookingPrice({ perDayPaise: -100, depositPaise: 0, rentalDays: 2 })
    ).toThrow();
    expect(() =>
      calculateBookingPrice({
        perDayPaise: Number.MAX_SAFE_INTEGER,
        depositPaise: 100,
        rentalDays: 2,
      })
    ).toThrow(/safe integer limit/i);
  });
});

describe('Phase 4 Transactional Booking, Conflict Engine, Concurrency & Expiry Suite', () => {
  let collegeA;
  let collegeB;
  let ownerA;
  let renterA1;
  let renterA2;
  let outsiderA;
  let pendingA;
  let studentB;
  let itemA;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  beforeEach(async () => {
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      RentalItem.deleteMany({}),
      Booking.deleteMany({}),
    ]);

    collegeA = await College.create({
      name: 'Alpha Institute',
      emailDomains: ['alpha.ac.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });
    collegeB = await College.create({
      name: 'Beta College',
      emailDomains: ['beta.edu.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });

    ownerA = await createStudent({
      fullName: 'Owner Alpha',
      email: 'owner@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-01',
    });
    renterA1 = await createStudent({
      fullName: 'Renter One',
      email: 'r1@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-02',
    });
    renterA2 = await createStudent({
      fullName: 'Renter Two',
      email: 'r2@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-03',
    });
    outsiderA = await createStudent({
      fullName: 'Unrelated Alpha Student',
      email: 'u3@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-04',
    });
    pendingA = await createStudent({
      fullName: 'Pending Alpha Student',
      email: 'pending@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-05',
      verificationStatus: 'PENDING_VERIFICATION',
    });
    studentB = await createStudent({
      fullName: 'Beta Student',
      email: 'b1@beta.edu.in',
      collegeId: collegeB._id,
      studentId: 'BET-01',
    });

    itemA = await createActiveListing({
      ownerId: ownerA.user._id,
      collegeId: collegeA._id,
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  });

  it('enforces authorization, self-booking, inactive item, cross-college, and duration rules', async () => {
    const start = futureDateStr(5);
    const end = futureDateStr(8);

    const guest = await request(app)
      .post('/api/v1/bookings')
      .set('Idempotency-Key', 'key-guest-123456')
      .send({ itemId: String(itemA._id), startDate: start, endDate: end });
    expect(guest.status).toBe(401);

    const pending = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${pendingA.token}`)
      .set('Idempotency-Key', 'key-pending-123456')
      .send({ itemId: String(itemA._id), startDate: start, endDate: end });
    expect(pending.status).toBe(403);

    const crossCollege = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${studentB.token}`)
      .set('Idempotency-Key', 'key-cross-123456')
      .send({ itemId: String(itemA._id), startDate: start, endDate: end });
    expect(crossCollege.status).toBe(403);

    const selfBook = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .set('Idempotency-Key', 'key-self-123456')
      .send({ itemId: String(itemA._id), startDate: start, endDate: end });
    expect(selfBook.status).toBe(400);
    expect(selfBook.body.code).toBe('SELF_BOOKING_NOT_ALLOWED');

    // Too short (1 day when min is 2) & too long (20 days when max is 14)
    const tooShort = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'key-short-123456')
      .send({ itemId: String(itemA._id), startDate: start, endDate: futureDateStr(6) });
    expect(tooShort.status).toBe(400);

    const tooLong = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'key-long-123456')
      .send({ itemId: String(itemA._id), startDate: start, endDate: futureDateStr(25) });
    expect(tooLong.status).toBe(400);

    // Paused item cannot receive bookings
    await RentalItem.updateOne({ _id: itemA._id }, { $set: { status: 'PAUSED' } });
    const pausedRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'key-paused-123456')
      .send({ itemId: String(itemA._id), startDate: start, endDate: end });
    expect(pausedRes.status).toBe(400);
  });

  it('detects all overlap shapes, allows adjacent intervals, preserves price snapshots, and guards listing archive', async () => {
    const s1 = futureDateStr(10);
    const e1 = futureDateStr(15);

    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'key-main-12345678')
      .send({ itemId: String(itemA._id), startDate: s1, endDate: e1 });

    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.booking.id;
    expect(createRes.body.data.booking.priceSnapshot.rentalTotalPaise).toBe(25000);
    expect(createRes.body.data.booking.priceSnapshot.estimatedTotalPaise).toBe(75000);

    // Availability calendar masks PII and shows blocked range
    const calRes = await request(app)
      .get(
        `/api/v1/rentals/${itemA._id}/availability?fromDate=${futureDateStr(1)}&toDate=${futureDateStr(30)}`
      )
      .set('Authorization', `Bearer ${renterA2.token}`);
    expect(calRes.status).toBe(200);
    expect(calRes.body.data.blockedRanges).toEqual([{ startDate: s1, endDate: e1 }]);
    expect(JSON.stringify(calRes.body)).not.toContain('Renter One');

    // Exact same, partial, inside, surrounding -> all conflict (409)
    const overlapCases = [
      [s1, e1],
      [futureDateStr(12), futureDateStr(17)],
      [futureDateStr(11), futureDateStr(14)],
      [futureDateStr(8), futureDateStr(18)],
    ];
    for (let i = 0; i < overlapCases.length; i++) {
      const [cs, ce] = overlapCases[i];
      const conflictRes = await request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${renterA2.token}`)
        .set('Idempotency-Key', `key-overlap-${i}-12345`)
        .send({ itemId: String(itemA._id), startDate: cs, endDate: ce });
      expect(conflictRes.status).toBe(409);
      expect(conflictRes.body.code).toBe('BOOKING_DATE_CONFLICT');
    }

    // Adjacent non-overlapping [15, 18) succeeds!
    const adjacentRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA2.token}`)
      .set('Idempotency-Key', 'key-adjacent-123456')
      .send({
        itemId: String(itemA._id),
        startDate: e1,
        endDate: futureDateStr(18),
      });
    expect(adjacentRes.status).toBe(201);

    // Owner edits listing price -> existing booking price snapshot stays immutable
    await RentalItem.updateOne(
      { _id: itemA._id },
      { $set: { 'pricing.perDayPaise': 99000 } }
    );
    const detailAfterPriceEdit = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${renterA1.token}`);
    expect(detailAfterPriceEdit.status).toBe(200);
    expect(detailAfterPriceEdit.body.data.booking.priceSnapshot.perDayPaise).toBe(5000);

    // Archiving listing while active holds exist is blocked (409)
    const archiveBlocked = await request(app)
      .delete(`/api/v1/rentals/${itemA._id}`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(archiveBlocked.status).toBe(409);
    expect(archiveBlocked.body.code).toBe('ACTIVE_BOOKING_HOLD_EXISTS');

    // Unrelated student & cross-college student cannot view booking details
    const unrelatedRead = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${outsiderA.token}`);
    expect(unrelatedRead.status).toBe(403);
  });

  it('enforces idempotency fingerprint matching and conflict detection', async () => {
    const s1 = futureDateStr(10);
    const e1 = futureDateStr(13);

    const first = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'idem-unique-key-9999')
      .send({ itemId: String(itemA._id), startDate: s1, endDate: e1 });
    expect(first.status).toBe(201);

    // Same key + identical payload -> returns original booking without duplicate
    const replay = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'idem-unique-key-9999')
      .send({ itemId: String(itemA._id), startDate: s1, endDate: e1 });
    expect(replay.status).toBe(200);
    expect(replay.body.data.booking.id).toBe(first.body.data.booking.id);
    expect(replay.body.data.idempotentReplay).toBe(true);
    expect(await Booking.countDocuments({ renterId: renterA1.user._id })).toBe(1);

    // Same key + different dates -> 409 IDEMPOTENCY_CONFLICT
    const mismatch = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'idem-unique-key-9999')
      .send({ itemId: String(itemA._id), startDate: futureDateStr(20), endDate: futureDateStr(23) });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.code).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('handles owner accept, non-owner block, reject release, renter cancel release, and non-renter block', async () => {
    const s1 = futureDateStr(10);
    const e1 = futureDateStr(13);

    const reqRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'key-flow-12345678')
      .send({ itemId: String(itemA._id), startDate: s1, endDate: e1 });
    const b1Id = reqRes.body.data.booking.id;

    // Non-owner cannot accept
    const nonOwnerAccept = await request(app)
      .patch(`/api/v1/bookings/${b1Id}/accept`)
      .set('Authorization', `Bearer ${renterA2.token}`);
    expect(nonOwnerAccept.status).toBe(403);

    // Owner accepts -> ACCEPTED still blocks availability
    const ownerAccept = await request(app)
      .patch(`/api/v1/bookings/${b1Id}/accept`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(ownerAccept.status).toBe(200);
    expect(ownerAccept.body.data.booking.status).toBe('ACCEPTED');

    const checkWhileAccepted = await request(app)
      .post(`/api/v1/rentals/${itemA._id}/availability/check`)
      .set('Authorization', `Bearer ${renterA2.token}`)
      .send({ startDate: s1, endDate: e1 });
    expect(checkWhileAccepted.body.data.available).toBe(false);

    // Non-renter cannot cancel
    const nonRenterCancel = await request(app)
      .patch(`/api/v1/bookings/${b1Id}/cancel`)
      .set('Authorization', `Bearer ${renterA2.token}`)
      .send({ reason: 'Trying to hijack' });
    expect(nonRenterCancel.status).toBe(403);

    // Renter cancels -> releases dates
    const renterCancel = await request(app)
      .patch(`/api/v1/bookings/${b1Id}/cancel`)
      .set('Authorization', `Bearer ${renterA1.token}`)
      .send({ reason: 'Schedule changed' });
    expect(renterCancel.status).toBe(200);
    expect(renterCancel.body.data.booking.status).toBe('CANCELLED');

    // Now Renter 2 can book the same dates, and Owner rejects -> releases dates again
    const req2 = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA2.token}`)
      .set('Idempotency-Key', 'key-flow-2-12345678')
      .send({ itemId: String(itemA._id), startDate: s1, endDate: e1 });
    expect(req2.status).toBe(201);
    const b2Id = req2.body.data.booking.id;

    const ownerReject = await request(app)
      .patch(`/api/v1/bookings/${b2Id}/reject`)
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({ reason: 'Not available on campus that week' });
    expect(ownerReject.status).toBe(200);
    expect(ownerReject.body.data.booking.status).toBe('REJECTED');

    const checkAfterReject = await request(app)
      .post(`/api/v1/rentals/${itemA._id}/availability/check`)
      .set('Authorization', `Bearer ${renterA1.token}`)
      .send({ startDate: s1, endDate: e1 });
    expect(checkAfterReject.body.data.available).toBe(true);
  });

  it('prevents double-booking under simultaneous overlapping transactions and allows concurrent non-overlapping bookings', async () => {
    // Also remove bookingLockVersion to verify migration safety for legacy documents!
    await RentalItem.updateOne({ _id: itemA._id }, { $unset: { bookingLockVersion: '' } });

    const s1 = futureDateStr(10);
    const e1 = futureDateStr(14);

    // 1. Two simultaneous overlapping requests
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${renterA1.token}`)
        .set('Idempotency-Key', 'concurrent-overlap-1')
        .send({ itemId: String(itemA._id), startDate: s1, endDate: e1 }),
      request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${renterA2.token}`)
        .set('Idempotency-Key', 'concurrent-overlap-2')
        .send({ itemId: String(itemA._id), startDate: futureDateStr(12), endDate: futureDateStr(16) }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);
    expect(await Booking.countDocuments({ itemId: itemA._id, status: 'REQUESTED' })).toBe(1);

    // 2. Two simultaneous non-overlapping requests on a fresh item both succeed via transaction retry
    const itemB = await createActiveListing({
      ownerId: ownerA.user._id,
      collegeId: collegeA._id,
      overrides: { title: 'Arduino Mega Lab Kit' },
    });

    const [nonOverlap1, nonOverlap2] = await Promise.all([
      request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${renterA1.token}`)
        .set('Idempotency-Key', 'concurrent-disjoint-1')
        .send({ itemId: String(itemB._id), startDate: futureDateStr(5), endDate: futureDateStr(7) }),
      request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${renterA2.token}`)
        .set('Idempotency-Key', 'concurrent-disjoint-2')
        .send({ itemId: String(itemB._id), startDate: futureDateStr(7), endDate: futureDateStr(10) }),
    ]);

    expect(nonOverlap1.status).toBe(201);
    expect(nonOverlap2.status).toBe(201);
    expect(await Booking.countDocuments({ itemId: itemB._id })).toBe(2);

    // 3. Simulated transient lock contention retries cleanly without creating duplicate bookings
    const origFindOneAndUpdate = RentalItem.findOneAndUpdate.bind(RentalItem);
    let callCount = 0;
    const lockSpy = vi.spyOn(RentalItem, 'findOneAndUpdate').mockImplementation((...args) => {
      callCount += 1;
      if (callCount === 1) {
        return {
          then: (_resolve, reject) => reject(Object.assign(new Error('WriteConflict'), { code: 112 })),
        };
      }
      return origFindOneAndUpdate(...args);
    });

    const retryRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'tx-retry-test-key-1')
      .send({ itemId: String(itemB._id), startDate: futureDateStr(12), endDate: futureDateStr(15) });

    lockSpy.mockRestore();
    expect(retryRes.status).toBe(201);
    expect(callCount).toBeGreaterThanOrEqual(2);
    expect(await Booking.countDocuments({ itemId: itemB._id })).toBe(3);
  });

  it('expires stale REQUESTED and ACCEPTED holds safely without overwriting CANCELLED/REJECTED or active holds', async () => {
    const bRequestedExpired = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'expiry-req-expired-1')
      .send({ itemId: String(itemA._id), startDate: futureDateStr(5), endDate: futureDateStr(7) });

    const bAcceptedExpired = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA1.token}`)
      .set('Idempotency-Key', 'expiry-acc-expired-1')
      .send({ itemId: String(itemA._id), startDate: futureDateStr(8), endDate: futureDateStr(10) });
    await request(app)
      .patch(`/api/v1/bookings/${bAcceptedExpired.body.data.booking.id}/accept`)
      .set('Authorization', `Bearer ${ownerA.token}`);

    const bActiveHold = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA2.token}`)
      .set('Idempotency-Key', 'expiry-active-hold-1')
      .send({ itemId: String(itemA._id), startDate: futureDateStr(11), endDate: futureDateStr(13) });

    const bCancelled = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterA2.token}`)
      .set('Idempotency-Key', 'expiry-cancelled-1')
      .send({ itemId: String(itemA._id), startDate: futureDateStr(14), endDate: futureDateStr(16) });
    await request(app)
      .patch(`/api/v1/bookings/${bCancelled.body.data.booking.id}/cancel`)
      .set('Authorization', `Bearer ${renterA2.token}`)
      .send({ reason: 'Changed plan' });

    const pastTime = new Date(Date.now() - 60_000);
    await Booking.updateMany(
      {
        _id: {
          $in: [
            bRequestedExpired.body.data.booking.id,
            bAcceptedExpired.body.data.booking.id,
            bCancelled.body.data.booking.id,
          ],
        },
      },
      { $set: { holdExpiresAt: pastTime } }
    );

    // Accepting already-expired request fails with 409 BOOKING_EXPIRED
    const lateAccept = await request(app)
      .patch(`/api/v1/bookings/${bRequestedExpired.body.data.booking.id}/accept`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(lateAccept.status).toBe(409);
    expect(lateAccept.body.code).toBe('BOOKING_EXPIRED');

    // Reset back to REQUESTED to verify batch expiry job directly
    await Booking.updateOne(
      { _id: bRequestedExpired.body.data.booking.id },
      { $set: { status: 'REQUESTED', holdExpiresAt: pastTime } }
    );

    const expirySummary = await expireStaleBookings();
    expect(expirySummary.expiredCount).toBe(2);

    const reqDoc = await Booking.findById(bRequestedExpired.body.data.booking.id);
    const accDoc = await Booking.findById(bAcceptedExpired.body.data.booking.id);
    const activeDoc = await Booking.findById(bActiveHold.body.data.booking.id);
    const cancelDoc = await Booking.findById(bCancelled.body.data.booking.id);

    expect(reqDoc.status).toBe('EXPIRED');
    expect(accDoc.status).toBe('EXPIRED');
    expect(activeDoc.status).toBe('REQUESTED');
    expect(cancelDoc.status).toBe('CANCELLED');
  });
});
