import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { DepositHold } from '../src/models/DepositHold.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { Service } from '../src/models/Service.js';
import { User } from '../src/models/User.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

async function createAccount({
  fullName,
  email,
  collegeId = null,
  studentId = undefined,
  role = 'STUDENT',
  verificationStatus = 'VERIFIED',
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
    verificationStatus,
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

describe('Phase 11 Admin Governance Bug Fixes & Edge-Case Security Suite', () => {
  let collegeA;
  let collegeB;
  let adminA;
  let superAdmin;
  let studentA1;
  let studentA2;
  let studentB1;
  let pausedRentalA;
  let draftRentalA;
  let rentalB;
  let pausedServiceA;
  let draftServiceA;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      RentalItem.deleteMany({}),
      Service.deleteMany({}),
      Booking.deleteMany({}),
      DepositHold.deleteMany({}),
    ]);

    collegeA = await College.create({
      name: 'CampusX Alpha Tech',
      code: 'CXA',
      emailDomains: ['alpha.ac.in'],
      timeZone: 'Asia/Kolkata',
      status: 'ACTIVE',
    });

    collegeB = await College.create({
      name: 'CampusX Beta Arts',
      code: 'CXB',
      emailDomains: ['beta.ac.in'],
      timeZone: 'Asia/Kolkata',
      status: 'ACTIVE',
    });

    adminA = await createAccount({
      fullName: 'Alpha Admin',
      email: 'admin@alpha.ac.in',
      collegeId: collegeA._id,
      role: 'ADMIN',
    });
    superAdmin = await createAccount({
      fullName: 'Root Super Admin',
      email: 'root@campusx.internal',
      collegeId: null,
      role: 'SUPER_ADMIN',
    });
    studentA1 = await createAccount({
      fullName: 'Aarav Renter',
      email: 'aarav@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'CXA-101',
    });
    studentA2 = await createAccount({
      fullName: 'Neha Owner',
      email: 'neha@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'CXA-102',
    });
    studentB1 = await createAccount({
      fullName: 'Beta Peer',
      email: 'peer@beta.ac.in',
      collegeId: collegeB._id,
      studentId: 'CXB-201',
    });

    pausedRentalA = await RentalItem.create({
      ownerId: studentA2.user._id,
      collegeId: collegeA._id,
      title: 'Sony Mirrorless Tripod',
      description: 'Lightweight aluminum tripod available for weekend film shoots.',
      category: 'PHOTOGRAPHY',
      condition: 'LIKE_NEW',
      images: [{ url: '/uploads/t.jpg', publicId: 't-1', storageProvider: 'local' }],
      pricing: { perDayPaise: 15000 },
      depositPaise: 40000,
      minRentalDays: 1,
      maxRentalDays: 7,
      pickupLocation: 'Media Lab Reception',
      status: 'PAUSED',
    });

    draftRentalA = await RentalItem.create({
      ownerId: studentA2.user._id,
      collegeId: collegeA._id,
      title: 'Incomplete Draft Mic',
      description: 'Still preparing images and pickup guide before publishing.',
      category: 'ELECTRONICS',
      condition: 'GOOD',
      images: [],
      pricing: { perDayPaise: 10000 },
      depositPaise: 20000,
      minRentalDays: 1,
      maxRentalDays: 5,
      pickupLocation: 'Library Desk',
      status: 'DRAFT',
    });

    rentalB = await RentalItem.create({
      ownerId: studentB1.user._id,
      collegeId: collegeB._id,
      title: 'Beta Acoustics Recorder',
      description: 'Portable stereo recorder for Beta campus theatre rehearsals.',
      category: 'ELECTRONICS',
      condition: 'NEW',
      images: [{ url: '/uploads/b.jpg', publicId: 'b-1', storageProvider: 'local' }],
      pricing: { perDayPaise: 12000 },
      depositPaise: 30000,
      minRentalDays: 1,
      maxRentalDays: 7,
      pickupLocation: 'Beta Auditorium',
      status: 'PAUSED',
    });

    pausedServiceA = await Service.create({
      providerId: studentA2.user._id,
      collegeId: collegeA._id,
      title: 'Poster Design for Symposiums',
      slug: 'poster-design-for-symposiums',
      description: 'Print-ready conference and student symposium poster graphics.',
      category: 'DESIGNING',
      pricing: { fixedPricePaise: 35000 },
      deliveryDays: 2,
      revisionsAllowed: 2,
      policyAccepted: true,
      policyAcceptedAt: new Date(),
      status: 'PAUSED',
    });

    draftServiceA = await Service.create({
      providerId: studentA2.user._id,
      collegeId: collegeA._id,
      title: 'Unfinished Draft Mentoring',
      slug: 'unfinished-draft-mentoring',
      description: 'Draft peer mentoring service not yet submitted by provider.',
      category: 'PROGRAMMING_TUTORING',
      pricing: { fixedPricePaise: 25000 },
      deliveryDays: 2,
      revisionsAllowed: 1,
      policyAccepted: true,
      policyAcceptedAt: new Date(),
      status: 'DRAFT',
    });

    const bookingA = await Booking.create({
      bookingNumber: 'CX-BK-20261210-P11A',
      requestFingerprint: 'fp-p11-a',
      itemId: pausedRentalA._id,
      ownerId: studentA2.user._id,
      renterId: studentA1.user._id,
      collegeId: collegeA._id,
      startDate: '2026-12-18',
      endDate: '2026-12-20',
      startAt: new Date('2026-12-17T18:30:00.000Z'),
      endAt: new Date('2026-12-19T18:30:00.000Z'),
      rentalDays: 2,
      timeZone: 'Asia/Kolkata',
      status: 'CONFIRMED',
      priceSnapshot: {
        pricingMethod: 'DAILY',
        perDayPaise: 15000,
        rentalTotalPaise: 30000,
        depositPaise: 40000,
        estimatedTotalPaise: 70000,
      },
    });

    const bookingB = await Booking.create({
      bookingNumber: 'CX-BK-20261210-P11B',
      requestFingerprint: 'fp-p11-b',
      itemId: rentalB._id,
      ownerId: studentB1.user._id,
      renterId: studentB1.user._id,
      collegeId: collegeB._id,
      startDate: '2026-12-18',
      endDate: '2026-12-19',
      startAt: new Date('2026-12-17T18:30:00.000Z'),
      endAt: new Date('2026-12-18T18:30:00.000Z'),
      rentalDays: 1,
      timeZone: 'Asia/Kolkata',
      status: 'CONFIRMED',
      priceSnapshot: {
        pricingMethod: 'DAILY',
        perDayPaise: 12000,
        rentalTotalPaise: 12000,
        depositPaise: 30000,
        estimatedTotalPaise: 42000,
      },
    });

    await DepositHold.create([
      {
        bookingId: bookingA._id,
        paymentId: new mongoose.Types.ObjectId(),
        renterId: studentA1.user._id,
        ownerId: studentA2.user._id,
        collegeId: collegeA._id,
        heldAmountPaise: 40000,
        status: 'HELD',
        isSimulated: true,
        heldAt: new Date(),
      },
      {
        bookingId: bookingB._id,
        paymentId: new mongoose.Types.ObjectId(),
        renterId: studentB1.user._id,
        ownerId: studentB1.user._id,
        collegeId: collegeB._id,
        heldAmountPaise: 30000,
        status: 'HELD',
        isSimulated: true,
        heldAt: new Date(),
      },
    ]);
  });

  it('allows PAUSED -> ACTIVE restore on rentals & services, blocks DRAFT -> ACTIVE, and enforces college isolation', async () => {
    // Student denied
    const studentTry = await request(app)
      .patch(`/api/v1/admin/rentals/${pausedRentalA._id}/status`)
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ status: 'ACTIVE', reason: 'Trying unauthorized restore' });
    expect(studentTry.status).toBe(403);

    // Cross-college ADMIN denied
    const crossCollege = await request(app)
      .patch(`/api/v1/admin/rentals/${rentalB._id}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ status: 'ACTIVE', reason: 'Trying cross-college restore' });
    expect(crossCollege.status).toBe(403);
    expect(crossCollege.body.code).toBe('CROSS_COLLEGE_ADMIN_FORBIDDEN');

    // DRAFT -> ACTIVE blocked on rental
    const draftRentalTry = await request(app)
      .patch(`/api/v1/admin/rentals/${draftRentalA._id}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ status: 'ACTIVE', reason: 'Attempt to bypass owner draft publishing' });
    expect(draftRentalTry.status).toBe(409);
    expect(draftRentalTry.body.code).toBe('DRAFT_MUST_BE_PUBLISHED_BY_OWNER');

    // PAUSED -> ACTIVE allowed on rental and logged
    const restoreRental = await request(app)
      .patch(`/api/v1/admin/rentals/${pausedRentalA._id}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ status: 'ACTIVE', reason: 'Owner uploaded clear photos; restoring active listing.' });
    expect(restoreRental.status).toBe(200);
    expect(restoreRental.body.data.listing.status).toBe('ACTIVE');

    // DRAFT -> ACTIVE blocked on service
    const draftServiceTry = await request(app)
      .patch(`/api/v1/admin/services/${draftServiceA._id}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ status: 'ACTIVE', reason: 'Attempt to bypass provider draft publishing' });
    expect(draftServiceTry.status).toBe(409);
    expect(draftServiceTry.body.code).toBe('DRAFT_MUST_BE_PUBLISHED_BY_PROVIDER');

    // PAUSED -> ACTIVE allowed on service and logged
    const restoreService = await request(app)
      .patch(`/api/v1/admin/services/${pausedServiceA._id}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ status: 'ACTIVE', reason: 'Clarified service scope compliance; restoring active.' });
    expect(restoreService.status).toBe(200);
    expect(restoreService.body.data.service.status).toBe('ACTIVE');

    // Partial & case-insensitive audit-log action filter with special regex chars stays safe
    const partialLogs = await request(app)
      .get('/api/v1/admin/audit-logs?action=listing_active')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(partialLogs.status).toBe(200);
    expect(partialLogs.body.data.auditLogs.length).toBe(2);

    const specialCharLogs = await request(app)
      .get('/api/v1/admin/audit-logs?action=bad(regex*')
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(specialCharLogs.status).toBe(200);
    expect(specialCharLogs.body.data.auditLogs).toEqual([]);
  });

  it('supports depositHolds search by bookingNumber/user name strictly inside college scope', async () => {
    const byBookingNumber = await request(app)
      .get('/api/v1/admin/transactions?tab=depositHolds&search=P11A')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(byBookingNumber.status).toBe(200);
    expect(byBookingNumber.body.data.items).toHaveLength(1);
    expect(byBookingNumber.body.data.items[0].bookingId.bookingNumber).toBe('CX-BK-20261210-P11A');
    expect(byBookingNumber.body.data.items[0].renterId.fullName).toBe('Aarav Renter');

    // Alpha admin cannot find Beta's deposit hold even by exact Beta booking number
    const crossSearch = await request(app)
      .get('/api/v1/admin/transactions?tab=depositHolds&search=P11B')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(crossSearch.status).toBe(200);
    expect(crossSearch.body.data.items).toHaveLength(0);

    // Search by student name works cleanly
    const byStudentName = await request(app)
      .get('/api/v1/admin/transactions?tab=depositHolds&search=Aarav')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(byStudentName.status).toBe(200);
    expect(byStudentName.body.data.items).toHaveLength(1);

    // Super admin with collegeId filter for Beta finds P11B
    const superBeta = await request(app)
      .get(`/api/v1/admin/transactions?tab=depositHolds&search=P11B&collegeId=${collegeB._id}`)
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(superBeta.status).toBe(200);
    expect(superBeta.body.data.items).toHaveLength(1);
    expect(superBeta.body.data.items[0].bookingId.bookingNumber).toBe('CX-BK-20261210-P11B');
  });
});
