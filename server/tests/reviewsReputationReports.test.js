import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { Conversation } from '../src/models/Conversation.js';
import { Message } from '../src/models/Message.js';
import { Notification } from '../src/models/Notification.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { Report } from '../src/models/Report.js';
import { Review } from '../src/models/Review.js';
import { Service } from '../src/models/Service.js';
import { ServiceOrder } from '../src/models/ServiceOrder.js';
import { User } from '../src/models/User.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

async function createAccount({ fullName, email, collegeId, studentId = '', role = 'STUDENT' }) {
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

describe('Phase 7 Reviews, Student Reputation & Admin Moderation Suite', () => {
  let collegeA;
  let collegeB;
  let ownerA;
  let renterA;
  let outsiderA;
  let adminA;
  let studentB;
  let adminB;
  let completedBooking;
  let incompleteBooking;
  let completedOrder;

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
      Booking.deleteMany({}),
      Service.deleteMany({}),
      ServiceOrder.deleteMany({}),
      Conversation.deleteMany({}),
      Message.deleteMany({}),
      Notification.deleteMany({}),
      Review.deleteMany({}),
      Report.deleteMany({}),
    ]);

    collegeA = await College.create({
      name: 'CampusX Alpha Institute',
      code: 'CXALPHA',
      emailDomains: ['alpha.ac.in'],
      timeZone: 'Asia/Kolkata',
      status: 'ACTIVE',
    });

    collegeB = await College.create({
      name: 'CampusX Beta College',
      code: 'CXBETA',
      emailDomains: ['beta.ac.in'],
      timeZone: 'Asia/Kolkata',
      status: 'ACTIVE',
    });

    ownerA = await createAccount({
      fullName: 'Vikram Provider',
      email: 'vikram.private@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'SEC-STID-001',
    });

    renterA = await createAccount({
      fullName: 'Neha Student',
      email: 'neha.private@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'SEC-STID-002',
    });

    outsiderA = await createAccount({
      fullName: 'Rohan Outsider',
      email: 'rohan@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'SEC-STID-003',
    });

    adminA = await createAccount({
      fullName: 'Prof Admin Alpha',
      email: 'admin@alpha.ac.in',
      collegeId: collegeA._id,
      role: 'ADMIN',
    });

    studentB = await createAccount({
      fullName: 'Beta Peer',
      email: 'peer@beta.ac.in',
      collegeId: collegeB._id,
      studentId: 'BETA-001',
    });

    adminB = await createAccount({
      fullName: 'Prof Admin Beta',
      email: 'admin@beta.ac.in',
      collegeId: collegeB._id,
      role: 'ADMIN',
    });

    const item = await RentalItem.create({
      ownerId: ownerA.user._id,
      collegeId: collegeA._id,
      title: 'Oscilloscope Portable',
      description: 'Dual channel USB oscilloscope for lab mini-projects.',
      category: 'LABORATORY',
      condition: 'GOOD',
      images: [
        {
          url: '/uploads/rentals/scope.jpg',
          publicId: 'rentals/scope.jpg',
          storageProvider: 'local',
          alt: 'Scope',
        },
      ],
      pricing: { perDayPaise: 15000, perWeekPaise: 70000 },
      depositPaise: 50000,
      minRentalDays: 1,
      maxRentalDays: 10,
      pickupLocation: 'Electronics Lab Desk',
      status: 'ACTIVE',
    });

    const now = new Date();
    completedBooking = await Booking.create({
      bookingNumber: 'CX-BK-20261201-COMP',
      itemId: item._id,
      ownerId: ownerA.user._id,
      renterId: renterA.user._id,
      collegeId: collegeA._id,
      startAt: new Date(now.getTime() - 4 * 86400000),
      endAt: new Date(now.getTime() - 2 * 86400000),
      startDate: '2026-12-01',
      endDate: '2026-12-03',
      rentalDays: 2,
      priceSnapshot: {
        perDayPaise: 15000,
        perWeekPaise: 70000,
        rentalTotalPaise: 30000,
        depositPaise: 50000,
        estimatedTotalPaise: 80000,
        pricingMethod: 'DAILY',
      },
      requestFingerprint: 'fp-comp-booking-01',
      status: 'COMPLETED',
      completedAt: now,
    });

    incompleteBooking = await Booking.create({
      bookingNumber: 'CX-BK-20261205-OPEN',
      itemId: item._id,
      ownerId: ownerA.user._id,
      renterId: renterA.user._id,
      collegeId: collegeA._id,
      startAt: new Date(now.getTime() + 5 * 86400000),
      endAt: new Date(now.getTime() + 6 * 86400000),
      startDate: '2026-12-20',
      endDate: '2026-12-21',
      rentalDays: 1,
      priceSnapshot: {
        perDayPaise: 15000,
        perWeekPaise: 70000,
        rentalTotalPaise: 15000,
        depositPaise: 50000,
        estimatedTotalPaise: 65000,
        pricingMethod: 'DAILY',
      },
      requestFingerprint: 'fp-open-booking-02',
      status: 'REQUESTED',
    });

    const service = await Service.create({
      providerId: ownerA.user._id,
      collegeId: collegeA._id,
      title: 'Arduino Debugging Session',
      slug: 'arduino-debugging-session',
      description: 'Hands-on sensor wiring and firmware troubleshooting help.',
      category: 'WEB_DEVELOPMENT',
      pricing: { fixedPricePaise: 20000 },
      deliveryDays: 2,
      revisionsIncluded: 1,
      policyAccepted: true,
      thumbnail: {
        url: '/uploads/services/ard.jpg',
        publicId: 'services/ard.jpg',
        storageProvider: 'local',
      },
      galleryImages: [
        {
          url: '/uploads/services/ard.jpg',
          publicId: 'services/ard.jpg',
          storageProvider: 'local',
          alt: 'Arduino',
        },
      ],
      status: 'ACTIVE',
    });

    completedOrder = await ServiceOrder.create({
      orderNumber: 'CX-SO-20261201-DONE',
      serviceId: service._id,
      providerId: ownerA.user._id,
      buyerId: renterA.user._id,
      collegeId: collegeA._id,
      serviceTitleSnapshot: service.title,
      serviceCategorySnapshot: service.category,
      deliveryDaysSnapshot: 2,
      revisionsAllowedSnapshot: 1,
      requirements: { description: 'Debug I2C OLED display freezing after 30 seconds.' },
      priceSnapshot: {
        currency: 'INR',
        servicePricePaise: 20000,
        additionalFeesPaise: 0,
        totalPaise: 20000,
      },
      requestFingerprint: 'fp-comp-order-01',
      status: 'COMPLETED',
      completedAt: now,
    });
  });

  it('enforces completed-only review rules, blocks duplicates/outsiders/self-reviews, and aggregates public reputation safely without PII leaks', async () => {
    // 1. Rejects review on non-COMPLETED booking
    const incompleteRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({
        targetType: 'RENTAL_BOOKING',
        bookingId: incompleteBooking._id.toString(),
        rating: 5,
        comment: 'Trying too early',
      });
    expect(incompleteRes.status).toBe(409);

    // 2. Rejects outsider & cross-college student
    const outsiderRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${outsiderA.token}`)
      .send({
        targetType: 'RENTAL_BOOKING',
        bookingId: completedBooking._id.toString(),
        rating: 1,
        comment: 'Outsider attempt',
      });
    expect(outsiderRes.status).toBe(403);

    const crossRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${studentB.token}`)
      .send({
        targetType: 'RENTAL_BOOKING',
        bookingId: completedBooking._id.toString(),
        rating: 5,
      });
    expect(crossRes.status).toBe(403);

    // 3. Eligibility check lists both completed transactions before reviewing
    const eligBefore = await request(app)
      .get('/api/v1/reviews/eligible')
      .set('Authorization', `Bearer ${renterA.token}`);
    expect(eligBefore.status).toBe(200);
    expect(eligBefore.body.data.pendingCount).toBe(2);

    // Invalid ratings & oversized (>500 chars) comments must fail Zod validation cleanly
    const badRatingHigh = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({
        targetType: 'RENTAL_BOOKING',
        bookingId: completedBooking._id.toString(),
        rating: 6,
      });
    expect(badRatingHigh.status).toBe(422);

    const badCommentLen = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({
        targetType: 'RENTAL_BOOKING',
        bookingId: completedBooking._id.toString(),
        rating: 5,
        comment: 'x'.repeat(501),
      });
    expect(badCommentLen.status).toBe(422);

    // 4. Renter submits 5-star rental review + concurrent duplicate check
    const [rev1, revDup] = await Promise.all([
      request(app)
        .post('/api/v1/reviews')
        .set('Authorization', `Bearer ${renterA.token}`)
        .send({
          targetType: 'RENTAL_BOOKING',
          bookingId: completedBooking._id.toString(),
          rating: 5,
          comment: 'Super clean equipment and punctual handover.',
        }),
      request(app)
        .post('/api/v1/reviews')
        .set('Authorization', `Bearer ${renterA.token}`)
        .send({
          targetType: 'RENTAL_BOOKING',
          bookingId: completedBooking._id.toString(),
          rating: 5,
          comment: 'Duplicate race attempt.',
        }),
    ]);

    const statuses = [rev1.status, revDup.status].sort();
    expect(statuses).toEqual([201, 409]);

    const createdReviewId = rev1.status === 201 ? rev1.body.data.review.id : revDup.body.data.review.id;

    // 5. Optional comment edit within configured edit window succeeds (preserves immutable rating)
    const editRes = await request(app)
      .patch(`/api/v1/reviews/${createdReviewId}`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ comment: 'Super clean equipment, well-calibrated, punctual handover.' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.review.rating).toBe(5);
    expect(editRes.body.data.review.editedAt).toBeTruthy();

    // 6. Renter also leaves 3-star service order review for ownerA
    const srvRev = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({
        targetType: 'SERVICE_ORDER',
        serviceOrderId: completedOrder._id.toString(),
        rating: 3,
        comment: 'Fixed the issue well, delivery was near deadline.',
      });
    expect(srvRev.status).toBe(201);

    // 7. Public profile aggregates 5 + 3 -> average 4.0, totalReviews 2, completedRental 1, completedService 1, zero PII!
    const profileRes = await request(app)
      .get(`/api/v1/users/${ownerA.user._id.toString()}/public-profile`)
      .set('Authorization', `Bearer ${outsiderA.token}`);
    expect(profileRes.status).toBe(200);
    const { profile, reputation, recentReviews } = profileRes.body.data;
    expect(profile.fullName).toBe('Vikram Provider');
    expect(profile.email).toBeUndefined();
    expect(profile.studentId).toBeUndefined();
    expect(profile.passwordHash).toBeUndefined();
    expect(reputation.averageRating).toBe(4);
    expect(reputation.totalReviews).toBe(2);
    expect(reputation.completedRentalCount).toBe(1);
    expect(reputation.completedServiceOrderCount).toBe(1);
    expect(recentReviews).toHaveLength(2);

    // Cross-college student cannot view ownerA public profile
    const crossProfile = await request(app)
      .get(`/api/v1/users/${ownerA.user._id.toString()}/public-profile`)
      .set('Authorization', `Bearer ${studentB.token}`);
    expect(crossProfile.status).toBe(403);
  });

  it('manages USER/MESSAGE/REVIEW reports, prevents duplicates, and runs college-scoped admin moderation & review hiding', async () => {
    // Seed a review and a message to report
    const revRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({
        targetType: 'RENTAL_BOOKING',
        bookingId: completedBooking._id.toString(),
        rating: 2,
        comment: 'Inappropriate harsh wording for moderation test.',
      });
    expect(revRes.status).toBe(201);
    const targetReviewId = revRes.body.data.review.id;

    const convRes = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ contextType: 'BOOKING', bookingId: completedBooking._id.toString() });
    const convId = convRes.body.data.conversation.id;

    const msgRes = await request(app)
      .post(`/api/v1/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${renterA.token}`)
      .send({ text: 'Pay me cash offline instead of the platform.' });
    const targetMsgId = msgRes.body.data.message.id;

    // 1. Self-report blocked
    const selfRep = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({
        targetType: 'USER',
        targetId: ownerA.user._id.toString(),
        reason: 'SPAM',
        description: 'Attempting to report my own profile account.',
      });
    expect(selfRep.status).toBe(400);

    // 2. Owner reports the message and the review
    const msgReportRes = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({
        targetType: 'MESSAGE',
        targetId: targetMsgId,
        reason: 'OFF_PLATFORM_SOLICITATION',
        description: 'User asked to handle rental payment off-platform in chat.',
      });
    expect(msgReportRes.status).toBe(201);

    const revReportRes = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({
        targetType: 'REVIEW',
        targetId: targetReviewId,
        reason: 'ABUSIVE_REVIEW',
        description: 'This review contains unwarranted abusive remarks violating policy.',
      });
    expect(revReportRes.status).toBe(201);
    const revReportId = revReportRes.body.data.report.id;

    // 3. Duplicate open report on same target blocked (409)
    const dupRep = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .send({
        targetType: 'REVIEW',
        targetId: targetReviewId,
        reason: 'ABUSIVE_REVIEW',
        description: 'Submitting a duplicate report while OPEN.',
      });
    expect(dupRep.status).toBe(409);

    // 4. Cross-college adminB cannot see or inspect collegeA reports
    const adminBList = await request(app)
      .get('/api/v1/admin/reports')
      .set('Authorization', `Bearer ${adminB.token}`);
    expect(adminBList.status).toBe(200);
    expect(adminBList.body.data.reports).toHaveLength(0);

    const adminBInspect = await request(app)
      .get(`/api/v1/admin/reports/${revReportId}`)
      .set('Authorization', `Bearer ${adminB.token}`);
    expect(adminBInspect.status).toBe(403);

    // 5. Same-college adminA inspects message report context + resolves review report hiding the review
    const msgDetail = await request(app)
      .get(`/api/v1/admin/reports/${msgReportRes.body.data.report.id}`)
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(msgDetail.status).toBe(200);
    expect(msgDetail.body.data.targetContext.type).toBe('MESSAGE');
    expect(msgDetail.body.data.targetContext.conversationExcerpt).toHaveLength(1);

    const underReview = await request(app)
      .patch(`/api/v1/admin/reports/${revReportId}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ status: 'UNDER_REVIEW', resolutionNote: 'Inspecting flagged review text.' });
    expect(underReview.status).toBe(200);
    expect(underReview.body.data.report.status).toBe('UNDER_REVIEW');

    const resolveHide = await request(app)
      .patch(`/api/v1/admin/reports/${revReportId}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        status: 'RESOLVED',
        resolutionNote: 'Confirmed policy violation; review hidden without touching rental payment ledger.',
        hideTargetReview: true,
      });
    expect(resolveHide.status).toBe(200);
    expect(resolveHide.body.data.report.status).toBe('RESOLVED');
    expect(resolveHide.body.data.reviewModerated).toBe(true);
    expect(resolveHide.body.data.report.auditLog.length).toBeGreaterThanOrEqual(3);

    // 6. Hidden review is excluded from ownerA's public reputation stats!
    const profileAfterMod = await request(app)
      .get(`/api/v1/users/${ownerA.user._id.toString()}/public-profile`)
      .set('Authorization', `Bearer ${outsiderA.token}`);
    expect(profileAfterMod.status).toBe(200);
    expect(profileAfterMod.body.data.reputation.totalReviews).toBe(0);
    expect(profileAfterMod.body.data.reputation.averageRating).toBe(0);
    expect(profileAfterMod.body.data.recentReviews).toHaveLength(0);
  });
});
