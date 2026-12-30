import express from 'express';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { validateEnvConfig } from '../src/config/env.js';
import { createAuthLimiter } from '../src/middleware/authRateLimiter.js';
import { sanitizeInput, sanitizeNoSqlPayload } from '../src/middleware/sanitizeInput.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Booking } from '../src/models/Booking.js';
import { College } from '../src/models/College.js';
import { Dispute } from '../src/models/Dispute.js';
import { PasswordResetToken } from '../src/models/PasswordResetToken.js';
import { RefreshSession } from '../src/models/RefreshSession.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { SchemaMigration } from '../src/models/SchemaMigration.js';
import { ServiceOrder } from '../src/models/ServiceOrder.js';
import { User } from '../src/models/User.js';
import { runPendingMigrations } from '../src/scripts/runMigrations.js';
import {
  deleteFromLocal,
  readPrivateEvidenceFromLocal,
  readServiceOrderFileFromLocal,
} from '../src/services/storage/local.provider.js';
import {
  clearS3ClientOverride,
  setS3ClientOverride,
} from '../src/services/storage/s3Private.provider.js';
import { storageService } from '../src/services/storage/storage.service.js';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  signAccessToken,
} from '../src/utils/crypto.js';
import { generateTotpCode } from '../src/utils/totp.js';

let replSet;

async function createAccount({
  fullName,
  email,
  collegeId = null,
  studentId = undefined,
  role = 'STUDENT',
  verificationStatus = 'VERIFIED',
  accountStatus = 'ACTIVE',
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
    accountStatus,
  });
  return { user, token: signAccessToken(user) };
}

describe('Security Hardening, Reliability, Migrations & IDOR Regression Suite', () => {
  let collegeA;
  let collegeB;
  let studentA1;
  let studentA2;
  let studentB1;
  let unscopedStudent;
  let suspendedStudent;
  let adminA;
  let rentalA1;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  afterEach(() => {
    clearS3ClientOverride();
    delete process.env.PRIVATE_STORAGE_PROVIDER;
    delete process.env.PRIVATE_S3_BUCKET;
    delete process.env.PRIVATE_S3_ACCESS_KEY_ID;
    delete process.env.PRIVATE_S3_SECRET_ACCESS_KEY;
    delete process.env.APP_ENV;
  });

  beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();

    collegeA = await College.create({
      name: 'Alpha Engineering College',
      emailDomains: ['alpha.ac.in'],
      status: 'ACTIVE',
    });
    collegeB = await College.create({
      name: 'Beta Institute of Technology',
      emailDomains: ['beta.ac.in'],
      status: 'ACTIVE',
    });

    studentA1 = await createAccount({
      fullName: 'Aarav Sharma',
      email: 'aarav@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALPHA001',
    });
    studentA2 = await createAccount({
      fullName: 'Diya Patel',
      email: 'diya@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALPHA002',
    });
    studentB1 = await createAccount({
      fullName: 'Rohan Verma',
      email: 'rohan@beta.ac.in',
      collegeId: collegeB._id,
      studentId: 'BETA001',
    });
    unscopedStudent = await createAccount({
      fullName: 'Unscoped Student',
      email: 'unscoped@alpha.ac.in',
      collegeId: null,
    });
    suspendedStudent = await createAccount({
      fullName: 'Suspended Student',
      email: 'suspended@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALPHA999',
      accountStatus: 'SUSPENDED',
    });
    adminA = await createAccount({
      fullName: 'College Admin A',
      email: 'admin@alpha.ac.in',
      collegeId: collegeA._id,
      role: 'ADMIN',
      verificationStatus: 'VERIFIED',
    });

    rentalA1 = await RentalItem.create({
      ownerId: studentA1.user._id,
      collegeId: collegeA._id,
      title: 'Digital Oscilloscope',
      description: 'Clean benchtop oscilloscope for electronics lab courses.',
      category: 'ELECTRONICS',
      condition: 'LIKE_NEW',
      pricing: { perDayPaise: 25000, perWeekPaise: 120000 },
      depositPaise: 100000,
      minRentalDays: 1,
      maxRentalDays: 14,
      pickupLocation: 'ECE Block',
      status: 'ACTIVE',
    });
  });

  it('strips MongoDB operator keys and prototype-pollution keys across payloads', () => {
    const clean = sanitizeNoSqlPayload({
      email: 'user@alpha.ac.in',
      $where: 'this.password == "123"',
      nested: {
        $gt: '',
        'a.b': 'dotted',
        safe: 'ok',
      },
      __proto__: { polluted: true },
      constructor: { prototype: { polluted: true } },
    });

    expect(clean).toEqual({
      email: 'user@alpha.ac.in',
      nested: { safe: 'ok' },
    });
    expect(Object.prototype.hasOwnProperty.call(clean, '$where')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(clean, '__proto__')).toBe(false);
  });

  it('rejects NoSQL operator injection on auth login and sets strict HTTP security headers', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: { $ne: '' }, password: { $gt: '' } });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('enforces CSRF Origin checks on cookie-based refresh and logout endpoints', async () => {
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://malicious-site.example')
      .send();

    expect(refreshRes.status).toBe(403);
    expect(refreshRes.body.code).toBe('CSRF_ORIGIN_MISMATCH');

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Referer', 'https://malicious-site.example/csrf-attack')
      .send();

    expect(logoutRes.status).toBe(403);
    expect(logoutRes.body.code).toBe('CSRF_ORIGIN_MISMATCH');
  });

  it('prevents mass assignment, rejects unsafe profileImage URLs, and blocks suspended password resets', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Priya Nair',
      email: 'priya@alpha.ac.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
      role: 'ADMIN',
      verificationStatus: 'VERIFIED',
      collegeId: collegeB._id.toString(),
      termsAccepted: true,
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.role).toBe('STUDENT');
    expect(regRes.body.data.user.verificationStatus).toBe('NOT_SUBMITTED');

    const xssProfileRes = await request(app)
      .patch('/api/v1/users/profile')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ profileImage: 'javascript:alert(1)' });

    expect(xssProfileRes.status).toBe(422);

    const rawToken = generateOpaqueToken();
    await PasswordResetToken.create({
      userId: suspendedStudent.user._id,
      tokenHash: hashOpaqueToken(rawToken),
      expiresAt: new Date(Date.now() + 600_000),
    });

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: rawToken,
      password: 'NewStrongPassword123',
      confirmPassword: 'NewStrongPassword123',
    });

    expect(resetRes.status).toBe(403);
    expect(resetRes.body.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('records audit logs for failed login, successful login, and refresh token reuse revocation', async () => {
    const failRes = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@alpha.ac.in',
      password: 'WrongPassword999',
    });
    expect(failRes.status).toBe(401);

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: 'aarav@alpha.ac.in',
      password: 'StrongPassword123',
    });
    expect(loginRes.status).toBe(200);
    const firstCookies = loginRes.headers['set-cookie'];

    const rotateRes = await agent.post('/api/v1/auth/refresh').send();
    expect(rotateRes.status).toBe(200);

    // Replay old cookie after rotation
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookies)
      .send();
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe('REFRESH_TOKEN_REUSED');

    const activeSessions = await RefreshSession.countDocuments({
      userId: studentA1.user._id,
      revokedAt: null,
    });
    expect(activeSessions).toBe(0);

    const auditActions = await AuditLog.find({ targetId: studentA1.user._id.toString() })
      .select('action')
      .lean();
    const actionNames = auditActions.map((entry) => entry.action);
    expect(actionNames).toContain('AUTH_LOGIN_FAILED');
    expect(actionNames).toContain('AUTH_LOGIN_SUCCESS');
    expect(actionNames).toContain('AUTH_REFRESH_TOKEN_REUSED');
  });

  it('enforces fail-closed college isolation and prevents IDOR across profiles, rentals, and bookings', async () => {
    const unscopedRentals = await request(app)
      .get('/api/v1/rentals')
      .set('Authorization', `Bearer ${unscopedStudent.token}`);
    expect(unscopedRentals.status).toBe(403);
    expect(unscopedRentals.body.code).toBe('COLLEGE_SCOPE_REQUIRED');

    const crossCollegeProfile = await request(app)
      .get(`/api/v1/users/${studentA1.user._id}/public-profile`)
      .set('Authorization', `Bearer ${studentB1.token}`);
    expect(crossCollegeProfile.status).toBe(403);
    expect(crossCollegeProfile.body.code).toBe('CROSS_COLLEGE_ACCESS');

    const nonOwnerEdit = await request(app)
      .patch(`/api/v1/rentals/${rentalA1._id}`)
      .set('Authorization', `Bearer ${studentA2.token}`)
      .send({ title: 'Hijacked Listing Title' });
    expect(nonOwnerEdit.status).toBe(403);

    const startAt = new Date(Date.now() + 86_400_000);
    const endAt = new Date(Date.now() + 2 * 86_400_000);
    const booking = await Booking.create({
      bookingNumber: 'CX-SEC-1001',
      requestFingerprint: 'sec-test-fp',
      itemId: rentalA1._id,
      ownerId: studentA1.user._id,
      renterId: studentA2.user._id,
      collegeId: collegeA._id,
      startDate: '2026-12-20',
      endDate: '2026-12-21',
      startAt,
      endAt,
      timeZone: 'Asia/Kolkata',
      rentalDays: 1,
      status: 'CONFIRMED',
      priceSnapshot: {
        perDayPaise: 25000,
        perWeekPaise: 120000,
        depositPaise: 100000,
        rentalTotalPaise: 25000,
        estimatedTotalPaise: 125000,
        pricingMethod: 'DAILY',
        currency: 'INR',
      },
    });

    const outsiderBooking = await request(app)
      .get(`/api/v1/bookings/${booking._id}`)
      .set('Authorization', `Bearer ${studentB1.token}`);
    expect(outsiderBooking.status).toBe(403);

    // Cross-college student cannot access College A handover route
    const outsiderHandover = await request(app)
      .get(`/api/v1/bookings/${booking._id}/handover`)
      .set('Authorization', `Bearer ${studentB1.token}`);
    expect(outsiderHandover.status).toBe(403);

    // Non-admin student cannot call admin endpoints
    const nonAdminRes = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${studentA1.token}`);
    expect(nonAdminRes.status).toBe(403);

    // College A admin can access College A analytics safely
    const adminOverview = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(adminOverview.status).toBe(200);
  });

  it('runs forward database migrations safely with dry-run preview and idempotency', async () => {
    await College.updateOne({ _id: collegeA._id }, { $unset: { timezone: '' } });

    const dryRunSummary = await runPendingMigrations({ dryRun: true });
    expect(dryRunSummary).toEqual([
      expect.objectContaining({
        version: '0001',
        status: 'DRY_RUN_PENDING',
      }),
    ]);
    expect(await SchemaMigration.countDocuments()).toBe(0);

    const appliedSummary = await runPendingMigrations({ dryRun: false });
    expect(appliedSummary[0].status).toBe('APPLIED');

    const repairedCollege = await College.findById(collegeA._id).lean();
    expect(repairedCollege.timezone).toBe('Asia/Kolkata');

    const secondRunSummary = await runPendingMigrations({ dryRun: false });
    expect(secondRunSummary[0].status).toBe('ALREADY_APPLIED');
  });

  it('enforces bounded rate limits with 429 Retry-After headers and blocks X-Forwarded-For spoofing when proxy trust is disabled', async () => {
    const miniApp = express();
    miniApp.post(
      '/limited',
      createAuthLimiter({
        windowMs: 60_000,
        limit: 2,
        message: 'Too many test requests.',
        skip: () => false,
      }),
      (_req, res) => res.status(200).json({ ok: true })
    );

    const first = await request(miniApp).post('/limited').set('X-Forwarded-For', '1.1.1.1');
    const second = await request(miniApp).post('/limited').set('X-Forwarded-For', '2.2.2.2');
    const blocked = await request(miniApp).post('/limited').set('X-Forwarded-For', '3.3.3.3');

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(blocked.body.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('supports production S3/R2 private object storage with signed download URLs, rejects traversal, and fails closed without S3 in production', async () => {
    await expect(readPrivateEvidenceFromLocal('../../secret.png')).rejects.toThrow(/Invalid private evidence key/i);
    await expect(readServiceOrderFileFromLocal('../package.json')).rejects.toThrow(/Invalid private service order file key/i);
    await expect(deleteFromLocal('..\\..\\etc\\passwd')).rejects.toThrow();

    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const pdfBuffer = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n', 'utf8');

    // Fail closed when APP_ENV=production and PRIVATE_STORAGE_PROVIDER=local
    process.env.APP_ENV = 'production';
    process.env.PRIVATE_STORAGE_PROVIDER = 'local';
    await expect(
      storageService.uploadPrivateEvidence(
        { buffer: pngHeader, mimetype: 'image/png', originalname: 'damage.png' },
        { uploadedById: studentA1.user._id }
      )
    ).rejects.toMatchObject({ statusCode: 501, code: 'PRIVATE_FILE_STORE_REQUIRED' });
    await expect(
      storageService.uploadPrivateServiceFile(
        { buffer: pdfBuffer, mimetype: 'application/pdf', originalname: 'deliverable.pdf' },
        { uploadedById: studentA1.user._id }
      )
    ).rejects.toMatchObject({ statusCode: 501, code: 'PRIVATE_FILE_STORE_REQUIRED' });

    // Configure mocked S3/R2 bucket cleanly
    const objectStore = new Map();
    process.env.PRIVATE_STORAGE_PROVIDER = 's3';
    process.env.PRIVATE_S3_BUCKET = 'campusx-private-test';
    process.env.PRIVATE_S3_ACCESS_KEY_ID = 'test-access-key';
    process.env.PRIVATE_S3_SECRET_ACCESS_KEY = 'test-secret-key';

    setS3ClientOverride({
      async send(command) {
        const name = command.constructor.name;
        if (name === 'PutObjectCommand') {
          objectStore.set(command.input.Key, Buffer.from(command.input.Body));
          return {};
        }
        if (name === 'GetObjectCommand') {
          const data = objectStore.get(command.input.Key);
          return {
            Body: {
              async transformToByteArray() {
                return new Uint8Array(data);
              },
            },
          };
        }
        if (name === 'DeleteObjectCommand') {
          objectStore.delete(command.input.Key);
          return {};
        }
        return {};
      },
      async createPresignedGetUrl({ bucket, key, expiresIn }) {
        return `https://private.r2.example/${bucket}/${key}?X-Amz-Expires=${expiresIn}&X-Amz-Signature=mock`;
      },
    });

    const uploadedEvidence = await storageService.uploadPrivateEvidence(
      { buffer: pngHeader, mimetype: 'image/png', originalname: 'crack.png' },
      { uploadedById: studentA1.user._id }
    );
    expect(uploadedEvidence.storageProvider).toBe('s3');
    expect(uploadedEvidence.storageKey).toMatch(/^private\/disputes\/[a-f0-9-]+\.png$/);

    const uploadedServiceFile = await storageService.uploadPrivateServiceFile(
      { buffer: pdfBuffer, mimetype: 'application/pdf', originalname: 'final-report.pdf' },
      { uploadedById: studentA1.user._id }
    );
    expect(uploadedServiceFile.storageProvider).toBe('s3');
    expect(uploadedServiceFile.storageKey).toMatch(/^private\/service_orders\/[a-f0-9-]+\.pdf$/);

    const booking = await Booking.create({
      bookingNumber: 'CX-S3-BK-1',
      requestFingerprint: 's3-fp-1',
      itemId: rentalA1._id,
      ownerId: studentA1.user._id,
      renterId: studentA2.user._id,
      collegeId: collegeA._id,
      startDate: '2026-12-22',
      endDate: '2026-12-23',
      startAt: new Date(Date.now() + 86_400_000),
      endAt: new Date(Date.now() + 2 * 86_400_000),
      timeZone: 'Asia/Kolkata',
      rentalDays: 1,
      status: 'DISPUTED',
      priceSnapshot: {
        perDayPaise: 25000,
        perWeekPaise: 120000,
        depositPaise: 100000,
        rentalTotalPaise: 25000,
        estimatedTotalPaise: 125000,
        pricingMethod: 'DAILY',
        currency: 'INR',
      },
    });

    const dispute = await Dispute.create({
      bookingId: booking._id,
      depositHoldId: new mongoose.Types.ObjectId(),
      itemId: rentalA1._id,
      collegeId: collegeA._id,
      raisedById: studentA1.user._id,
      raisedByRole: 'OWNER',
      renterId: studentA2.user._id,
      ownerId: studentA1.user._id,
      reasonCategory: 'DAMAGE_TO_ITEM',
      title: 'Lens cap scratch observed on return',
      description: 'Lens cap scratch observed on return inspection.',
      evidence: [uploadedEvidence],
    });

    const serviceOrder = await ServiceOrder.create({
      orderNumber: 'CX-S3-SO-1',
      requestFingerprint: 's3-so-fp-1',
      serviceId: new mongoose.Types.ObjectId(),
      buyerId: studentA2.user._id,
      providerId: studentA1.user._id,
      collegeId: collegeA._id,
      serviceTitleSnapshot: 'Lab Diagram Cleanup',
      serviceCategorySnapshot: 'GRAPHIC_DESIGN',
      deliveryDaysSnapshot: 2,
      revisionsAllowedSnapshot: 1,
      requirements: {
        description: 'Deliver clean exported architecture PDF.',
        referenceFiles: [uploadedServiceFile],
      },
      priceSnapshot: {
        servicePricePaise: 50000,
        additionalFeesPaise: 0,
        totalPaise: 50000,
      },
    });

    const signedEvidenceRes = await request(app)
      .get(`/api/v1/disputes/${dispute._id}/evidence/${uploadedEvidence.evidenceId}?delivery=signed-url`)
      .set('Authorization', `Bearer ${studentA2.token}`);
    expect(signedEvidenceRes.status).toBe(200);
    expect(signedEvidenceRes.body.data.url).toContain('X-Amz-Signature=mock');
    expect(signedEvidenceRes.body.data.expiresInSeconds).toBe(120);

    const streamOrderFileRes = await request(app)
      .get(`/api/v1/service-orders/${serviceOrder._id}/files/${uploadedServiceFile.fileId}`)
      .set('Authorization', `Bearer ${studentA2.token}`);
    expect(streamOrderFileRes.status).toBe(200);
    expect(Buffer.from(streamOrderFileRes.body).toString('utf8')).toContain('%PDF-1.7');

    // Cross-college student and unscoped ADMIN must fail closed on private file downloads
    const crossCollegeOrderRes = await request(app)
      .get(`/api/v1/service-orders/${serviceOrder._id}/files/${uploadedServiceFile.fileId}`)
      .set('Authorization', `Bearer ${studentB1.token}`);
    expect(crossCollegeOrderRes.status).toBe(403);

    const unscopedAdmin = await createAccount({
      fullName: 'Unscoped Admin',
      email: 'noscope-admin@alpha.ac.in',
      collegeId: null,
      role: 'ADMIN',
      verificationStatus: 'VERIFIED',
    });
    const unscopedAdminFileRes = await request(app)
      .get(`/api/v1/service-orders/${serviceOrder._id}/files/${uploadedServiceFile.fileId}`)
      .set('Authorization', `Bearer ${unscopedAdmin.token}`);
    expect(unscopedAdminFileRes.status).toBe(403);
    expect(unscopedAdminFileRes.body.code).toBe('COLLEGE_SCOPE_DENIED');

    // Env validation ensures S3 credentials and Zod 4 validation succeed
    const s3Env = validateEnvConfig({
      NODE_ENV: 'production',
      APP_ENV: 'staging',
      MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/campusx',
      CLIENT_URL: 'https://campusx-staging.vercel.app',
      JWT_ACCESS_SECRET: 'K9xP#mV2qL7zR4wN8cB6tY1hJ5fD3gS9X!',
      OTP_PEPPER: 'Q8mW4zK2vB9xN6pR3tL7yH5!',
      STUDENT_AUTH_PROVIDER: 'firebase',
      FIREBASE_PROJECT_ID: 'campusx-staging-test',
      FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@campusx-staging-test.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nTESTKEYDATA\\n-----END PRIVATE KEY-----\\n',
      EMAIL_PROVIDER: 'resend',
      EMAIL_FROM: 'CampusX <no-reply@campusx.ac.in>',
      RESEND_API_KEY: 're_test_staging_key_12345',
      COOKIE_SECURE: 'true',
      COOKIE_SAME_SITE: 'none',
      IMAGE_STORAGE_PROVIDER: 'cloudinary',
      CLOUDINARY_CLOUD_NAME: 'demo-cloud',
      CLOUDINARY_API_KEY: 'demo-key',
      CLOUDINARY_API_SECRET: 'demo-secret',
      PRIVATE_STORAGE_PROVIDER: 's3',
      PRIVATE_S3_BUCKET: 'campusx-private',
      PRIVATE_S3_ACCESS_KEY_ID: 'key-id',
      PRIVATE_S3_SECRET_ACCESS_KEY: 'secret-key',
      ALLOW_MOCK_PAYMENTS_IN_STAGING: 'true',
      PAYMENT_PROVIDER: 'mock',
      MOCK_PAYMENTS_ENABLED: 'true',
    });
    expect(s3Env.PRIVATE_STORAGE_PROVIDER).toBe('s3');
    expect(s3Env.PRIVATE_SIGNED_URL_TTL_SECONDS).toBe(120);
  });

  it('supports optional Admin TOTP MFA enrollment, challenge verification, single-use recovery codes, audit logs, and secure disable', async () => {
    // Students cannot enroll admin MFA
    const studentEnroll = await request(app)
      .post('/api/v1/auth/mfa/enroll')
      .set('Authorization', `Bearer ${studentA1.token}`);
    expect(studentEnroll.status).toBe(403);
    expect(studentEnroll.body.code).toBe('FORBIDDEN');

    // Un-enrolled admin logs in with password directly (zero disruption)
    const directAdminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@alpha.ac.in',
      password: 'StrongPassword123',
    });
    expect(directAdminLogin.status).toBe(200);
    expect(directAdminLogin.body.data.accessToken).toBeDefined();
    expect(directAdminLogin.body.data.mfaRequired).toBeUndefined();

    // Enroll TOTP MFA
    const startEnroll = await request(app)
      .post('/api/v1/auth/mfa/enroll')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(startEnroll.status).toBe(200);
    const { manualSecret, otpauthUri } = startEnroll.body.data;
    expect(manualSecret).toBeTruthy();
    expect(otpauthUri).toContain('otpauth://totp/');

    const confirmRes = await request(app)
      .post('/api/v1/auth/mfa/confirm')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        password: 'StrongPassword123',
        code: generateTotpCode(manualSecret),
      });
    expect(confirmRes.status).toBe(200);
    const recoveryCodes = confirmRes.body.data.recoveryCodes;
    expect(recoveryCodes).toHaveLength(8);

    // /auth/me shows mfaEnabled=true without leaking secretEncrypted or recovery hashes
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${adminA.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.mfaEnabled).toBe(true);
    expect(JSON.stringify(meRes.body)).not.toContain(manualSecret);
    expect(JSON.stringify(meRes.body)).not.toContain('secretEncrypted');

    // Admin login now returns MFA challenge without access/refresh tokens
    const challengeLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@alpha.ac.in',
      password: 'StrongPassword123',
    });
    expect(challengeLogin.status).toBe(200);
    expect(challengeLogin.body.data.mfaRequired).toBe(true);
    expect(challengeLogin.body.data.accessToken).toBeUndefined();
    const challengeToken = challengeLogin.body.data.mfaChallengeToken;

    // Invalid code fails
    const badMfa = await request(app).post('/api/v1/auth/mfa/verify').send({
      mfaChallengeToken: challengeToken,
      code: '000000',
    });
    expect(badMfa.status).toBe(401);
    expect(badMfa.body.code).toBe('INVALID_MFA_CODE');

    // Valid TOTP succeeds
    const validTotpLogin = await request(app).post('/api/v1/auth/mfa/verify').send({
      mfaChallengeToken: challengeToken,
      code: generateTotpCode(manualSecret),
    });
    expect(validTotpLogin.status).toBe(200);
    expect(validTotpLogin.body.data.accessToken).toBeDefined();
    expect(validTotpLogin.body.data.method).toBe('TOTP');

    // Single-use recovery code works once and fails on replay
    const singleRecovery = recoveryCodes[0];
    const recoveryLogin = await request(app).post('/api/v1/auth/mfa/verify').send({
      mfaChallengeToken: challengeToken,
      code: singleRecovery,
    });
    expect(recoveryLogin.status).toBe(200);
    expect(recoveryLogin.body.data.method).toBe('RECOVERY_CODE');

    const replayRecovery = await request(app).post('/api/v1/auth/mfa/verify').send({
      mfaChallengeToken: challengeToken,
      code: singleRecovery,
    });
    expect(replayRecovery.status).toBe(401);
    expect(replayRecovery.body.code).toBe('INVALID_MFA_CODE');

    // Secure disable requires password + TOTP/recovery code
    const disableRes = await request(app)
      .post('/api/v1/auth/mfa/disable')
      .set('Authorization', `Bearer ${adminA.token}`)
      .send({
        password: 'StrongPassword123',
        code: generateTotpCode(manualSecret),
      });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.enabled).toBe(false);

    const postDisableLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@alpha.ac.in',
      password: 'StrongPassword123',
    });
    expect(postDisableLogin.status).toBe(200);
    expect(postDisableLogin.body.data.accessToken).toBeDefined();

    const adminAudits = await AuditLog.find({ actorId: adminA.user._id }).select('action').lean();
    const auditActions = adminAudits.map((a) => a.action);
    expect(auditActions).toContain('ADMIN_MFA_ENROLL_STARTED');
    expect(auditActions).toContain('ADMIN_MFA_ENABLED');
    expect(auditActions).toContain('ADMIN_MFA_LOGIN_FAILED');
    expect(auditActions).toContain('ADMIN_MFA_LOGIN_SUCCESS');
    expect(auditActions).toContain('ADMIN_MFA_RECOVERY_USED');
    expect(auditActions).toContain('ADMIN_MFA_DISABLED');
  });

  it('strips own __proto__/constructor/prototype keys and blocks GHSA-5cx5-32j5-vrmm option injection', async () => {
    const req = {
      body: JSON.parse('{"title":"Safe","__proto__":{"polluted":true},"constructor":{"bad":1}}'),
      params: JSON.parse('{"id":"abc","__proto__":{"role":"ADMIN"},"prototype":{"x":1}}'),
      query: JSON.parse('{"search":"calc","__proto__":{"limit":999},"constructor":{"y":2}}'),
    };
    let nextCalled = false;
    sanitizeInput(req, {}, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);
    expect(Object.hasOwn(req.body, '__proto__')).toBe(false);
    expect(Object.hasOwn(req.body, 'constructor')).toBe(false);
    expect(Object.hasOwn(req.params, '__proto__')).toBe(false);
    expect(Object.hasOwn(req.params, 'prototype')).toBe(false);
    expect(Object.hasOwn(req.query, '__proto__')).toBe(false);
    expect(Object.hasOwn(req.query, 'constructor')).toBe(false);

    // Verify Mongoose 9.13.5 keeps select:false fields hidden even if an own __proto__ option object is supplied
    const protoOpts = JSON.parse('{"__proto__":{"projection":{"passwordHash":1}}}');
    const fetched = await User.findOne({ _id: studentA1.user._id }, null, protoOpts);
    expect(fetched).toBeTruthy();
    expect(fetched.passwordHash).toBeUndefined();

    // Verify Mongoose 9.13.5 ignores own __proto__ keys on aggregate options too
    const aggOpts = JSON.parse('{"__proto__":{"allowDiskUse":true,"comment":"injected"}}');
    const agg = User.aggregate([{ $match: { _id: studentA1.user._id } }], aggOpts);
    expect(agg.options.allowDiskUse).toBeUndefined();
    expect(agg.options.comment).toBeUndefined();
    const aggRows = await agg.exec();
    expect(aggRows).toHaveLength(1);
  });
});
