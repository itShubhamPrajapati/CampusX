import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { validateEnvConfig } from '../src/config/env.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { Dispute } from '../src/models/Dispute.js';
import { Payment } from '../src/models/Payment.js';
import { PlatformSetting } from '../src/models/PlatformSetting.js';
import { RefreshSession } from '../src/models/RefreshSession.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { Report } from '../src/models/Report.js';
import { Review } from '../src/models/Review.js';
import { Service } from '../src/models/Service.js';
import { ServiceOrder } from '../src/models/ServiceOrder.js';
import { User } from '../src/models/User.js';
import { verifyAndInitializeIndexes } from '../src/scripts/initIndexes.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

async function createAccount({
  fullName,
  email,
  collegeId = null,
  studentId = undefined,
  role = 'STUDENT',
  verificationStatus = 'VERIFIED',
  department = 'Computer Science',
}) {
  const passwordHash = await hashPassword('StrongPassword123');
  const user = await User.create({
    fullName,
    email,
    passwordHash,
    collegeId,
    ...(studentId ? { studentId } : {}),
    department,
    academicYear: 'THIRD_YEAR',
    role,
    emailVerifiedAt: new Date(),
    verificationStatus,
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

describe('Phase 8 Admin Analytics, Management, Exports, Settings & Production Readiness Suite', () => {
  let collegeA;
  let collegeB;
  let adminA;
  let adminB;
  let superAdmin;
  let studentA1;
  let studentA2;
  let studentB1;
  let rentalA;
  let rentalB;
  let serviceA;
  let completedBookingA;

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
      RefreshSession.deleteMany({}),
      RentalItem.deleteMany({}),
      Service.deleteMany({}),
      Booking.deleteMany({}),
      ServiceOrder.deleteMany({}),
      Payment.deleteMany({}),
      Dispute.deleteMany({}),
      Report.deleteMany({}),
      Review.deleteMany({}),
      PlatformSetting.deleteMany({}),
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
      fullName: 'Alpha Moderator',
      email: 'admin@alpha.ac.in',
      collegeId: collegeA._id,
      role: 'ADMIN',
    });

    adminB = await createAccount({
      fullName: 'Beta Moderator',
      email: 'admin@beta.ac.in',
      collegeId: collegeB._id,
      role: 'ADMIN',
    });

    superAdmin = await createAccount({
      fullName: 'Root Super Admin',
      email: 'root@campusx.internal',
      collegeId: null,
      role: 'SUPER_ADMIN',
    });

    studentA1 = await createAccount({
      fullName: '=CMD|calc', // intentional spreadsheet formula name to verify CSV formula neutralization
      email: 'a1.secret@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-101',
      verificationStatus: 'VERIFIED',
    });

    studentA2 = await createAccount({
      fullName: 'Meera Nair',
      email: 'a2.secret@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-102',
      verificationStatus: 'PENDING_VERIFICATION',
    });

    studentB1 = await createAccount({
      fullName: 'Siddharth Beta',
      email: 'b1.secret@beta.ac.in',
      collegeId: collegeB._id,
      studentId: 'BET-201',
      verificationStatus: 'VERIFIED',
    });

    rentalA = await RentalItem.create({
      ownerId: studentA1.user._id,
      collegeId: collegeA._id,
      title: 'Raspberry Pi 5 Kit',
      description: 'Complete microcontroller starter kit with display and sensors.',
      category: 'ELECTRONICS',
      condition: 'LIKE_NEW',
      images: [
        {
          url: '/uploads/rentals/pi.jpg',
          publicId: 'rentals/pi.jpg',
          storageProvider: 'local',
          alt: 'Pi kit',
        },
      ],
      pricing: { perDayPaise: 10000, perWeekPaise: 50000 },
      depositPaise: 30000,
      minRentalDays: 1,
      maxRentalDays: 7,
      pickupLocation: 'CS Lab Counter',
      status: 'ACTIVE',
    });

    rentalB = await RentalItem.create({
      ownerId: studentB1.user._id,
      collegeId: collegeB._id,
      title: 'Beta Tripod',
      description: 'Heavy duty camera tripod belonging strictly to Beta college.',
      category: 'PHOTOGRAPHY',
      condition: 'GOOD',
      images: [
        {
          url: '/uploads/rentals/tripod.jpg',
          publicId: 'rentals/tripod.jpg',
          storageProvider: 'local',
          alt: 'Tripod',
        },
      ],
      pricing: { perDayPaise: 8000, perWeekPaise: 40000 },
      depositPaise: 20000,
      minRentalDays: 1,
      maxRentalDays: 5,
      pickupLocation: 'Media Room',
      status: 'ACTIVE',
    });

    serviceA = await Service.create({
      providerId: studentA1.user._id,
      collegeId: collegeA._id,
      title: 'LaTeX Thesis Formatting',
      slug: 'latex-thesis-formatting',
      description: 'Convert your final project documentation into IEEE LaTeX templates cleanly.',
      category: 'DOCUMENT_FORMATTING',
      pricing: { fixedPricePaise: 25000 },
      deliveryDays: 2,
      revisionsIncluded: 2,
      policyAccepted: true,
      thumbnail: {
        url: '/uploads/services/tex.jpg',
        publicId: 'services/tex.jpg',
        storageProvider: 'local',
      },
      galleryImages: [
        {
          url: '/uploads/services/tex.jpg',
          publicId: 'services/tex.jpg',
          storageProvider: 'local',
          alt: 'LaTeX',
        },
      ],
      status: 'ACTIVE',
    });

    const now = new Date();
    completedBookingA = await Booking.create({
      bookingNumber: 'CX-BK-20261201-P8A1',
      itemId: rentalA._id,
      ownerId: studentA1.user._id,
      renterId: studentA2.user._id,
      collegeId: collegeA._id,
      startAt: new Date(now.getTime() - 5 * 86400000),
      endAt: new Date(now.getTime() - 3 * 86400000),
      startDate: '2026-12-01',
      endDate: '2026-12-03',
      rentalDays: 2,
      priceSnapshot: {
        perDayPaise: 10000,
        perWeekPaise: 50000,
        rentalTotalPaise: 20000,
        depositPaise: 30000,
        estimatedTotalPaise: 50000,
        pricingMethod: 'DAILY',
      },
      requestFingerprint: 'p8-fp-comp-1',
      status: 'COMPLETED',
      requestedAt: new Date(now.getTime() - 6 * 86400000),
      completedAt: now,
    });

    await Booking.create({
      bookingNumber: 'CX-BK-20261209-P8A2',
      itemId: rentalA._id,
      ownerId: studentA1.user._id,
      renterId: studentA2.user._id,
      collegeId: collegeA._id,
      startAt: new Date(now.getTime() + 2 * 86400000),
      endAt: new Date(now.getTime() + 4 * 86400000),
      startDate: '2026-12-12',
      endDate: '2026-12-14',
      rentalDays: 2,
      priceSnapshot: {
        perDayPaise: 10000,
        perWeekPaise: 50000,
        rentalTotalPaise: 20000,
        depositPaise: 30000,
        estimatedTotalPaise: 50000,
        pricingMethod: 'DAILY',
      },
      requestFingerprint: 'p8-fp-act-2',
      status: 'ACCEPTED',
      requestedAt: now,
      holdExpiresAt: new Date(now.getTime() + 86400000),
    });

    await ServiceOrder.create({
      orderNumber: 'CX-SO-20261201-P8O1',
      serviceId: serviceA._id,
      providerId: studentA1.user._id,
      buyerId: studentA2.user._id,
      collegeId: collegeA._id,
      serviceTitleSnapshot: serviceA.title,
      serviceCategorySnapshot: serviceA.category,
      deliveryDaysSnapshot: 2,
      revisionsAllowedSnapshot: 2,
      requirements: { description: 'Format IEEE 12 page report cleanly with figures.' },
      priceSnapshot: {
        currency: 'INR',
        servicePricePaise: 25000,
        additionalFeesPaise: 0,
        totalPaise: 25000,
      },
      requestFingerprint: 'p8-fp-order-1',
      status: 'COMPLETED',
      requestedAt: new Date(now.getTime() - 3 * 86400000),
      completedAt: now,
    });

    await Payment.create({
      transactionReference: 'CX-MOCK-P8-1',
      targetType: 'BOOKING',
      bookingId: completedBookingA._id,
      itemId: rentalA._id,
      renterId: studentA2.user._id,
      ownerId: studentA1.user._id,
      collegeId: collegeA._id,
      rentalAmountPaise: 20000,
      depositAmountPaise: 30000,
      serviceAmountPaise: 0,
      totalPayablePaise: 50000,
      status: 'SUCCEEDED',
      providerPaymentId: 'MOCK-PAY-P8-1',
      idempotencyKey: 'p8-pay-key-1',
      requestFingerprint: 'p8-pay-fp-1',
      receiptNumber: 'RCPT-P8-01',
      completedAt: now,
    });

    await Review.create({
      reviewerId: studentA2.user._id,
      revieweeId: studentA1.user._id,
      collegeId: collegeA._id,
      targetType: 'RENTAL_BOOKING',
      bookingId: completedBookingA._id,
      rating: 5,
      comment: 'Awesome hardware kit!',
    });

    await Report.create({
      reporterId: studentA2.user._id,
      targetType: 'USER',
      targetId: studentA1.user._id,
      reportedUserId: studentA1.user._id,
      collegeId: collegeA._id,
      reason: 'SPAM',
      description: 'Testing moderation queue metrics cleanly.',
      status: 'OPEN',
    });
  });

  it('enforces college-scoped vs platform-wide analytics, rejects students & invalid dates, and returns accurate aggregations', async () => {
    // Student rejected
    const studentTry = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${studentA1.token}`);
    expect(studentTry.status).toBe(403);

    // Invalid custom date range rejected
    const badDateRes = await request(app)
      .get('/api/v1/admin/analytics/overview?preset=custom&fromDate=2026-12-10&toDate=2026-12-01')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(badDateRes.status).toBe(400);

    // College ADMIN cannot override collegeId query param
    const crossScopeTry = await request(app)
      .get(`/api/v1/admin/analytics/overview?collegeId=${collegeB._id.toString()}`)
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(crossScopeTry.status).toBe(403);

    // Admin A sees College A only (2 students, 1 active rental, 1 active service, 2 bookings, 1 completed order, 1 review, 1 open report)
    const overviewA = await request(app)
      .get('/api/v1/admin/analytics/overview?preset=30d')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(overviewA.status).toBe(200);
    const snapA = overviewA.body.data.currentSnapshot;
    expect(snapA.registeredStudents).toBe(2);
    expect(snapA.verifiedStudents).toBe(1);
    expect(snapA.pendingVerifications).toBe(1);
    expect(snapA.activeRentals).toBe(1);
    expect(snapA.activeServices).toBe(1);
    expect(snapA.totalBookings).toBe(2);
    expect(snapA.completedBookings).toBe(1);
    expect(snapA.totalServiceOrders).toBe(1);
    expect(snapA.completedServiceOrders).toBe(1);
    expect(snapA.openReports).toBe(1);
    expect(snapA.totalReviews).toBe(1);
    expect(overviewA.body.data.simulatedFinanceSummary.isSimulated).toBe(true);
    expect(overviewA.body.data.simulatedFinanceSummary.simulatedPaymentVolumePaise).toBe(50000);
    // Percentage change must be null (not fabricated) when previous window has 0 count
    expect(overviewA.body.data.periodComparisons.newStudentRegistrations.percentChange).toBeNull();

    // SuperAdmin sees platform-wide totals across both colleges (3 students, 2 active rentals)
    const overviewGlobal = await request(app)
      .get('/api/v1/admin/analytics/overview?preset=30d')
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(overviewGlobal.status).toBe(200);
    expect(overviewGlobal.body.data.scope.isGlobal).toBe(true);
    expect(overviewGlobal.body.data.currentSnapshot.registeredStudents).toBe(3);
    expect(overviewGlobal.body.data.currentSnapshot.activeRentals).toBe(2);

    // Detailed analytics endpoints succeed with real aggregations
    const [usersRes, rentalsRes, servicesRes, bookingsRes, ordersRes, disputesRes, reviewsRes] =
      await Promise.all([
        request(app).get('/api/v1/admin/analytics/users').set('Authorization', `Bearer ${adminA.token}`),
        request(app).get('/api/v1/admin/analytics/rentals').set('Authorization', `Bearer ${adminA.token}`),
        request(app).get('/api/v1/admin/analytics/services').set('Authorization', `Bearer ${adminA.token}`),
        request(app).get('/api/v1/admin/analytics/bookings').set('Authorization', `Bearer ${adminA.token}`),
        request(app)
          .get('/api/v1/admin/analytics/service-orders')
          .set('Authorization', `Bearer ${adminA.token}`),
        request(app).get('/api/v1/admin/analytics/disputes').set('Authorization', `Bearer ${adminA.token}`),
        request(app).get('/api/v1/admin/analytics/reviews').set('Authorization', `Bearer ${adminA.token}`),
      ]);

    expect(usersRes.status).toBe(200);
    expect(rentalsRes.status).toBe(200);
    expect(rentalsRes.body.data.trendingRentals[0].bookingRequests).toBe(2);
    expect(servicesRes.status).toBe(200);
    expect(servicesRes.body.data.trendingServices[0].orderCount).toBe(1);
    expect(bookingsRes.status).toBe(200);
    expect(ordersRes.status).toBe(200);
    expect(disputesRes.status).toBe(200);
    expect(reviewsRes.status).toBe(200);
    expect(reviewsRes.body.data.summary.averageRating).toBe(5);
  });

  it('enforces user management boundaries, listing/service moderation, read-only transactions & append-only audit logs', async () => {
    // 1. Cross-college user inspection/suspension rejected for adminB
    const crossInspect = await request(app)
      .get(`/api/v1/admin/users/${studentA1.user._id.toString()}`)
      .set('Authorization', `Bearer ${adminB.token}`);
    expect(crossInspect.status).toBe(403);

    // 2. College ADMIN cannot modify SUPER_ADMIN or self
    const modSuper = await request(app)
      .patch(`/api/v1/admin/users/${superAdmin.user._id.toString()}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        accountStatus: 'SUSPENDED',
        reason: 'Attempting privilege boundary violation.',
        confirm: true,
      });
    expect(modSuper.status).toBe(403);

    const modSelf = await request(app)
      .patch(`/api/v1/admin/users/${adminA.user._id.toString()}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        accountStatus: 'SUSPENDED',
        reason: 'Self suspension should be blocked cleanly.',
        confirm: true,
      });
    expect(modSelf.status).toBe(400);

    // 3. AdminA suspends studentA2 safely -> logs USER_ACCOUNT_SUSPENDED & preserves non-PII list fields
    const usersList = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(usersList.status).toBe(200);
    expect(usersList.body.data.users[0].email).toBeUndefined();
    expect(usersList.body.data.users[0].passwordHash).toBeUndefined();

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${studentA2.user._id.toString()}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        accountStatus: 'SUSPENDED',
        reason: 'Repeated unverified spam submissions violating college rules.',
        confirm: true,
      });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.user.accountStatus).toBe('SUSPENDED');

    // 4. Rental archive blocked while activeBookingA is ACCEPTED, but PAUSED succeeds and creates AuditLog
    const archiveBlocked = await request(app)
      .patch(`/api/v1/admin/rentals/${rentalA._id.toString()}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        status: 'ARCHIVED',
        reason: 'Trying to archive item with active booking.',
      });
    expect(archiveBlocked.status).toBe(409);

    const pauseRental = await request(app)
      .patch(`/api/v1/admin/rentals/${rentalA._id.toString()}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        status: 'PAUSED',
        reason: 'Safety check requested before next pickup cycle.',
      });
    expect(pauseRental.status).toBe(200);
    expect(pauseRental.body.data.listing.status).toBe('PAUSED');

    // Cross-college rental moderation blocked
    const crossRental = await request(app)
      .patch(`/api/v1/admin/rentals/${rentalB._id.toString()}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        status: 'PAUSED',
        reason: 'Cross college moderation check.',
      });
    expect(crossRental.status).toBe(403);

    // Service moderation
    const pauseService = await request(app)
      .patch(`/api/v1/admin/services/${serviceA._id.toString()}/status`)
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        status: 'PAUSED',
        reason: 'Temporarily reviewing formatting portfolio requirements.',
      });
    expect(pauseService.status).toBe(200);

    // 5. Read-only transactions oversight
    const txBookings = await request(app)
      .get('/api/v1/admin/transactions?tab=bookings')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(txBookings.status).toBe(200);
    expect(txBookings.body.data.readOnly).toBe(true);
    expect(txBookings.body.data.items).toHaveLength(2);

    // 6. Audit logs college-scoped & append-only model hooks reject mutation/deletion
    const logsA = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(logsA.status).toBe(200);
    expect(logsA.body.data.auditLogs.length).toBeGreaterThanOrEqual(3);

    const logsB = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminB.token}`);
    expect(logsB.status).toBe(200);
    expect(logsB.body.data.auditLogs).toHaveLength(0);

    await expect(
      AuditLog.updateOne({}, { $set: { reason: 'tampered' } })
    ).rejects.toThrow(/append-only/i);
  });

  it('generates safe formula-escaped CSV exports, enforces platform settings permissions, and validates production env + indexes', async () => {
    // 1. Export students CSV: escapes leading "=" formula injection, excludes private email & logs audit
    const csvRes = await request(app)
      .get('/api/v1/admin/exports/students?preset=30d')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/i);
    expect(csvRes.headers['content-disposition']).toMatch(/campusx-students-.*\.csv/);
    expect(csvRes.text).toContain(`"'=CMD|calc"`);
    expect(csvRes.text).not.toContain('a1.secret@alpha.ac.in');
    expect(csvRes.text).not.toContain('Siddharth Beta');

    // Verify audit log recorded CSV_EXPORT_GENERATED
    const exportLogs = await AuditLog.find({ action: 'CSV_EXPORT_GENERATED' }).lean();
    expect(exportLogs.length).toBeGreaterThanOrEqual(1);

    // 2. Platform settings permission boundaries
    // College ADMIN cannot edit GLOBAL settings
    const adminGlobalTry = await request(app)
      .patch('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({ scope: 'GLOBAL', registrationEnabled: false });
    expect(adminGlobalTry.status).toBe(403);

    // College ADMIN can update own college announcement
    const adminCollegeOk = await request(app)
      .patch('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        scope: 'COLLEGE',
        announcementText: 'Mid-semester exam week library hours extended!',
      });
    expect(adminCollegeOk.status).toBe(200);
    expect(adminCollegeOk.body.data.setting.announcementText).toContain('Mid-semester');

    // SUPER_ADMIN can pause new registrations globally -> registration endpoint actually rejects
    const pauseReg = await request(app)
      .patch('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ scope: 'GLOBAL', registrationEnabled: false });
    expect(pauseReg.status).toBe(200);

    const regBlocked = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Blocked Signup',
      email: 'newbie@alpha.ac.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
    });
    expect(regBlocked.status).toBe(403);
    expect(regBlocked.body.code).toBe('REGISTRATION_DISABLED');

    // 3. Production environment validation checks
    expect(() =>
      validateEnvConfig({
        NODE_ENV: 'production',
        CLIENT_URL: 'https://campusx.example.com',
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
        // Missing MONGODB_URI
      })
    ).toThrow(/MONGODB_URI is required in production/);

    expect(() =>
      validateEnvConfig({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/campusx',
        CLIENT_URL: '*',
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
    ).toThrow(/Wildcard CLIENT_URL origins are forbidden/);

    expect(() =>
      validateEnvConfig({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/campusx',
        CLIENT_URL: 'https://campusx.example.com',
        MOCK_PAYMENTS_ENABLED: 'true',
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
    ).toThrow(/MOCK_PAYMENTS_ENABLED=true is forbidden in production/);

    // 4. Safe index audit verifies Phase 7 & 8 indexes without dropping data
    const indexReport = await verifyAndInitializeIndexes({ createMissing: true });
    const auditedModels = new Set(indexReport.map((r) => r.model));
    expect(auditedModels.has('AuditLog')).toBe(true);
    expect(auditedModels.has('PlatformSetting')).toBe(true);
    expect(auditedModels.has('Conversation')).toBe(true);
    expect(auditedModels.has('Message')).toBe(true);
    expect(auditedModels.has('Notification')).toBe(true);
    expect(auditedModels.has('Review')).toBe(true);
    expect(auditedModels.has('Report')).toBe(true);
    expect(indexReport.every((r) => r.conflicts.length === 0)).toBe(true);
  });
});
