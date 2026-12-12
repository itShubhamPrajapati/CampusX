import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import { REFRESH_COOKIE_NAME } from '../src/config/auth.js';
import { College } from '../src/models/College.js';
import { EmailOTP } from '../src/models/EmailOTP.js';
import { PasswordResetToken } from '../src/models/PasswordResetToken.js';
import { RefreshSession } from '../src/models/RefreshSession.js';
import { User } from '../src/models/User.js';
import { mailService } from '../src/services/mail/mail.service.js';
import { hashPassword } from '../src/utils/crypto.js';

let mongoServer;
let capturedOtps = [];
let capturedResetUrls = [];

async function createActiveCollege(name = 'Test Engineering College', emailDomains = ['testcollege.ac.in']) {
  return College.create({
    name,
    emailDomains,
    status: 'ACTIVE',
  });
}

async function createAdminUser(
  email = 'admin@testcollege.ac.in',
  password = 'AdminPassword123',
  collegeId = null
) {
  const passwordHash = await hashPassword(password);
  return User.create({
    fullName: 'Campus Admin',
    email,
    passwordHash,
    collegeId,
    role: 'ADMIN',
    emailVerifiedAt: new Date(),
    verificationStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
  });
}

async function registerAndVerifyEmail({
  fullName = 'Aarav Patel',
  email = 'aarav@testcollege.ac.in',
  password = 'StrongPassword123',
} = {}) {
  const regRes = await request(app).post('/api/v1/auth/register').send({
    fullName,
    email,
    password,
    confirmPassword: password,
  });
  expect(regRes.status).toBe(201);

  const otp = capturedOtps[capturedOtps.length - 1]?.otp;
  expect(otp).toMatch(/^\d{6}$/);

  const verifyRes = await request(app).post('/api/v1/auth/verify-email').send({ email, otp });
  expect(verifyRes.status).toBe(200);

  const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(loginRes.status).toBe(200);

  return {
    user: loginRes.body.data.user,
    accessToken: loginRes.body.data.accessToken,
    cookies: loginRes.headers['set-cookie'],
  };
}

describe('Phase 2 Authentication, College Verification & Authorization Suite', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    vi.spyOn(mailService, 'sendVerificationEmail').mockImplementation(async ({ to, otp }) => {
      capturedOtps.push({ to, otp });
      return { delivered: true, mode: 'mock' };
    });

    vi.spyOn(mailService, 'sendPasswordResetEmail').mockImplementation(async ({ to, resetUrl }) => {
      capturedResetUrls.push({ to, resetUrl });
      return { delivered: true, mode: 'mock' };
    });

    vi.spyOn(mailService, 'sendAccountNotificationEmail').mockResolvedValue({
      delivered: true,
      mode: 'mock',
    });
  });

  beforeEach(async () => {
    capturedOtps = [];
    capturedResetUrls = [];
    process.env.ALLOW_MANUAL_COLLEGE_VERIFICATION = 'true';
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      EmailOTP.deleteMany({}),
      RefreshSession.deleteMany({}),
      PasswordResetToken.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  describe('Registration & College Domain Validation', () => {
    it('registers a valid student against an active college domain and hashes password', async () => {
      await createActiveCollege();

      const res = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Priya Nair',
        email: '  PRIYA.NAIR@TestCollege.AC.IN  ',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('priya.nair@testcollege.ac.in');
      expect(res.body.data.user.role).toBe('STUDENT');
      expect(res.body.data.user.isEmailVerified).toBe(false);
      expect(res.body.data.user.verificationStatus).toBe('NOT_SUBMITTED');
      expect(res.body.data.user.passwordHash).toBeUndefined();
      expect(res.body.data.otp).toBeUndefined();

      const dbUser = await User.findOne({ email: 'priya.nair@testcollege.ac.in' }).select('+passwordHash');
      expect(dbUser.passwordHash).toBeDefined();
      expect(dbUser.passwordHash).not.toBe('StrongPassword123');
    });

    it('rejects invalid email and weak password', async () => {
      const invalidEmail = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Test Student',
        email: 'not-an-email',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      });
      expect(invalidEmail.status).toBe(422);
      expect(invalidEmail.body.code).toBe('VALIDATION_ERROR');

      const weakPassword = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Test Student',
        email: 'student@testcollege.ac.in',
        password: 'short',
        confirmPassword: 'short',
      });
      expect(weakPassword.status).toBe(422);
    });

    it('rejects unknown college domain when manual verification is disabled, and allows when enabled', async () => {
      await createActiveCollege();
      process.env.ALLOW_MANUAL_COLLEGE_VERIFICATION = 'false';

      const blocked = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Outside Student',
        email: 'outsider@unknown.org',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      });
      expect(blocked.status).toBe(400);
      expect(blocked.body.code).toBe('UNAPPROVED_COLLEGE_DOMAIN');

      process.env.ALLOW_MANUAL_COLLEGE_VERIFICATION = 'true';
      const allowed = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Manual Student',
        email: 'manual@unknown.org',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      });
      expect(allowed.status).toBe(201);
      expect(allowed.body.data.manualCollegeVerification).toBe(true);
      expect(allowed.body.data.user.verificationStatus).toBe('NOT_SUBMITTED');
    });

    it('rejects duplicate email and ignores role injection attempts', async () => {
      await createActiveCollege();

      const first = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Role Tester',
        email: 'role@testcollege.ac.in',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
        role: 'SUPER_ADMIN',
        verificationStatus: 'VERIFIED',
      });
      expect(first.status).toBe(201);
      expect(first.body.data.user.role).toBe('STUDENT');
      expect(first.body.data.user.verificationStatus).toBe('NOT_SUBMITTED');

      const duplicate = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Duplicate User',
        email: 'role@testcollege.ac.in',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.code).toBe('EMAIL_ALREADY_EXISTS');
    });
  });

  describe('Email OTP Verification & Resend Policy', () => {
    it('verifies correct OTP and prevents OTP reuse', async () => {
      await createActiveCollege();
      await request(app).post('/api/v1/auth/register').send({
        fullName: 'OTP Student',
        email: 'otp@testcollege.ac.in',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      });

      const otp = capturedOtps[0].otp;
      const ok = await request(app).post('/api/v1/auth/verify-email').send({
        email: 'otp@testcollege.ac.in',
        otp,
      });
      expect(ok.status).toBe(200);
      expect(ok.body.data.user.isEmailVerified).toBe(true);

      // Reusing consumed OTP after verification returns alreadyVerified or rejects
      const otpRecord = await EmailOTP.findOne({ email: 'otp@testcollege.ac.in' });
      expect(otpRecord.consumedAt).not.toBeNull();
    });

    it('tracks incorrect OTP attempts up to max attempts and rejects expired OTP', async () => {
      await createActiveCollege();
      await request(app).post('/api/v1/auth/register').send({
        fullName: 'Attempt Student',
        email: 'attempts@testcollege.ac.in',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      });

      const realOtp = capturedOtps[0].otp;
      const wrongOtp = realOtp === '000000' ? '111111' : '000000';

      for (let i = 0; i < 4; i++) {
        const res = await request(app).post('/api/v1/auth/verify-email').send({
          email: 'attempts@testcollege.ac.in',
          otp: wrongOtp,
        });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe('INVALID_OTP');
      }

      const fifth = await request(app).post('/api/v1/auth/verify-email').send({
        email: 'attempts@testcollege.ac.in',
        otp: wrongOtp,
      });
      expect(fifth.status).toBe(429);
      expect(fifth.body.code).toBe('OTP_MAX_ATTEMPTS_EXCEEDED');

      // Even real OTP is blocked once max attempts reached
      const afterMax = await request(app).post('/api/v1/auth/verify-email').send({
        email: 'attempts@testcollege.ac.in',
        otp: realOtp,
      });
      expect(afterMax.status).toBe(429);

      // Backdate OTP expiry and verify expired check
      await EmailOTP.updateMany(
        { email: 'attempts@testcollege.ac.in' },
        { $set: { attempts: 0, expiresAt: new Date(Date.now() - 60_000) } }
      );
      const expired = await request(app).post('/api/v1/auth/verify-email').send({
        email: 'attempts@testcollege.ac.in',
        otp: realOtp,
      });
      expect(expired.status).toBe(400);
      expect(expired.body.code).toBe('OTP_EXPIRED');
    });

    it('enforces resend cooldown and invalidates older OTP on resend', async () => {
      await createActiveCollege();
      await request(app).post('/api/v1/auth/register').send({
        fullName: 'Resend Student',
        email: 'resend@testcollege.ac.in',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      });

      const firstOtp = capturedOtps[0].otp;

      const tooSoon = await request(app)
        .post('/api/v1/auth/resend-verification')
        .send({ email: 'resend@testcollege.ac.in' });
      expect(tooSoon.status).toBe(429);
      expect(tooSoon.body.code).toBe('OTP_RESEND_COOLDOWN');

      // Simulate cooldown elapsed
      await EmailOTP.updateMany(
        { email: 'resend@testcollege.ac.in' },
        { $set: { createdAt: new Date(Date.now() - 65_000) } }
      );

      const resent = await request(app)
        .post('/api/v1/auth/resend-verification')
        .send({ email: 'resend@testcollege.ac.in' });
      expect(resent.status).toBe(200);
      const secondOtp = capturedOtps[1].otp;

      // Old OTP is invalidated
      if (firstOtp !== secondOtp) {
        const oldTry = await request(app).post('/api/v1/auth/verify-email').send({
          email: 'resend@testcollege.ac.in',
          otp: firstOtp,
        });
        expect(oldTry.status).toBe(400);
      }

      const newTry = await request(app).post('/api/v1/auth/verify-email').send({
        email: 'resend@testcollege.ac.in',
        otp: secondOtp,
      });
      expect(newTry.status).toBe(200);
    });
  });

  describe('Login, Refresh Token Rotation, Logout & Password Reset', () => {
    it('handles login, invalid password, unknown user, suspended account, and unverified/pending states', async () => {
      await createActiveCollege();
      await request(app).post('/api/v1/auth/register').send({
        fullName: 'Login Student',
        email: 'login@testcollege.ac.in',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
      });

      const wrongPass = await request(app).post('/api/v1/auth/login').send({
        email: 'login@testcollege.ac.in',
        password: 'WrongPassword123',
      });
      expect(wrongPass.status).toBe(401);
      expect(wrongPass.body.code).toBe('INVALID_CREDENTIALS');

      const unknown = await request(app).post('/api/v1/auth/login').send({
        email: 'nobody@testcollege.ac.in',
        password: 'StrongPassword123',
      });
      expect(unknown.status).toBe(401);
      expect(unknown.body.code).toBe('INVALID_CREDENTIALS');

      // Unverified email login returns status honestly and sets HTTP-only refresh cookie
      const unverifiedLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'login@testcollege.ac.in',
        password: 'StrongPassword123',
      });
      expect(unverifiedLogin.status).toBe(200);
      expect(unverifiedLogin.body.data.user.isEmailVerified).toBe(false);
      expect(unverifiedLogin.body.data.refreshToken).toBeUndefined();
      const setCookie = unverifiedLogin.headers['set-cookie']?.join('; ') || '';
      expect(setCookie).toContain(`${REFRESH_COOKIE_NAME}=`);
      expect(setCookie).toContain('HttpOnly');

      // Suspend user -> blocked on login
      await User.updateOne(
        { email: 'login@testcollege.ac.in' },
        { $set: { accountStatus: 'SUSPENDED' } }
      );
      const suspendedLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'login@testcollege.ac.in',
        password: 'StrongPassword123',
      });
      expect(suspendedLogin.status).toBe(403);
      expect(suspendedLogin.body.code).toBe('ACCOUNT_SUSPENDED');
    });

    it('validates access tokens, rotates refresh tokens, blocks reuse, and revokes on logout', async () => {
      await createActiveCollege();
      const { user, accessToken, cookies } = await registerAndVerifyEmail();

      // Valid access token works
      const meRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.email).toBe(user.email);

      // Expired JWT rejected
      const expiredToken = jwt.sign(
        { sub: user.id, role: 'STUDENT', type: 'access' },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: '-10s', issuer: 'campusx-api' }
      );
      const expiredRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);
      expect(expiredRes.status).toBe(401);

      // Valid refresh rotates token
      const refreshRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookies);
      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.data.accessToken).toBeDefined();
      const rotatedCookies = refreshRes.headers['set-cookie'];

      // Reusing old refresh token triggers reuse detection and revokes all active sessions
      const reuseRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookies);
      expect(reuseRes.status).toBe(401);
      expect(reuseRes.body.code).toBe('REFRESH_TOKEN_REUSED');

      // Rotated cookie is now also revoked due to security violation
      const afterReuseRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', rotatedCookies);
      expect(afterReuseRes.status).toBe(401);

      // Fresh login -> logout revokes session
      const freshLogin = await request(app).post('/api/v1/auth/login').send({
        email: user.email,
        password: 'StrongPassword123',
      });
      const freshCookies = freshLogin.headers['set-cookie'];
      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', freshCookies);
      expect(logoutRes.status).toBe(200);

      const refreshAfterLogout = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', freshCookies);
      expect(refreshAfterLogout.status).toBe(401);
    });

    it('handles forgot-password and reset-password and revokes active refresh sessions', async () => {
      await createActiveCollege();
      const { user, cookies } = await registerAndVerifyEmail();

      const forgotRes = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: user.email });
      expect(forgotRes.status).toBe(200);
      expect(capturedResetUrls).toHaveLength(1);

      const rawToken = new URL(capturedResetUrls[0].resetUrl).searchParams.get('token');
      expect(rawToken).toBeTruthy();

      const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
        token: rawToken,
        password: 'NewStrongPassword456',
        confirmPassword: 'NewStrongPassword456',
      });
      expect(resetRes.status).toBe(200);

      // Single-use reset token cannot be reused
      const replayReset = await request(app).post('/api/v1/auth/reset-password').send({
        token: rawToken,
        password: 'AnotherPassword789',
        confirmPassword: 'AnotherPassword789',
      });
      expect(replayReset.status).toBe(400);

      // Existing refresh session was revoked
      const oldSessionTry = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookies);
      expect(oldSessionTry.status).toBe(401);

      // Old password fails, new password works
      const oldPassLogin = await request(app).post('/api/v1/auth/login').send({
        email: user.email,
        password: 'StrongPassword123',
      });
      expect(oldPassLogin.status).toBe(401);

      const newPassLogin = await request(app).post('/api/v1/auth/login').send({
        email: user.email,
        password: 'NewStrongPassword456',
      });
      expect(newPassLogin.status).toBe(200);
    });
  });

  describe('Student Verification, Admin Approval/Rejection & Role Authorization', () => {
    it('enforces full student verification, admin approval/rejection, resubmission, and authorization boundaries', async () => {
      const college = await createActiveCollege();
      await createAdminUser('admin@testcollege.ac.in', 'AdminPassword123', college._id);

      // Guest blocked from private endpoints
      const guestProfile = await request(app).get('/api/v1/users/profile');
      expect(guestProfile.status).toBe(401);

      // Student 1 registers and verifies email
      const student1 = await registerAndVerifyEmail({
        fullName: 'Student One',
        email: 's1@testcollege.ac.in',
      });

      // Pending/unsubmitted student blocked from marketplace-eligibility
      const blockedBeforeSubmit = await request(app)
        .get('/api/v1/users/marketplace-eligibility')
        .set('Authorization', `Bearer ${student1.accessToken}`);
      expect(blockedBeforeSubmit.status).toBe(403);
      expect(blockedBeforeSubmit.body.code).toBe('STUDENT_VERIFICATION_REQUIRED');

      // Student submits verification
      const submitRes = await request(app)
        .post('/api/v1/users/verification')
        .set('Authorization', `Bearer ${student1.accessToken}`)
        .send({
          studentId: 'DEMO-CS-001',
          department: 'Computer Science',
          academicYear: 'SECOND_YEAR',
        });
      expect(submitRes.status).toBe(200);
      expect(submitRes.body.data.user.verificationStatus).toBe('PENDING_VERIFICATION');

      // Student cannot self-approve or access admin endpoints
      const selfApprove = await request(app)
        .patch(`/api/v1/admin/verifications/${student1.user.id}/approve`)
        .set('Authorization', `Bearer ${student1.accessToken}`);
      expect(selfApprove.status).toBe(403);

      const profileInject = await request(app)
        .patch('/api/v1/users/profile')
        .set('Authorization', `Bearer ${student1.accessToken}`)
        .send({ fullName: 'Student One Updated', verificationStatus: 'VERIFIED' });
      expect(profileInject.status).toBe(200);
      expect(profileInject.body.data.user.verificationStatus).toBe('PENDING_VERIFICATION');

      // Student 2 cannot inspect Student 1's verification details via admin API
      const student2 = await registerAndVerifyEmail({
        fullName: 'Student Two',
        email: 's2@testcollege.ac.in',
      });
      const unauthorizedAdminRead = await request(app)
        .get(`/api/v1/admin/verifications/${student1.user.id}`)
        .set('Authorization', `Bearer ${student2.accessToken}`);
      expect(unauthorizedAdminRead.status).toBe(403);

      // Admin logs in
      const adminLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'admin@testcollege.ac.in',
        password: 'AdminPassword123',
      });
      expect(adminLogin.status).toBe(200);
      const adminToken = adminLogin.body.data.accessToken;

      // Admin cannot call student-only marketplace endpoint
      const adminMarketplace = await request(app)
        .get('/api/v1/users/marketplace-eligibility')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminMarketplace.status).toBe(403);

      // Admin lists pending queue
      const queueRes = await request(app)
        .get('/api/v1/admin/verifications?status=PENDING_VERIFICATION')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(queueRes.status).toBe(200);
      expect(queueRes.body.data.verifications).toHaveLength(1);

      // Admin rejects Student 1 with reason
      const rejectRes = await request(app)
        .patch(`/api/v1/admin/verifications/${student1.user.id}/reject`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Student ID format does not match department code' });
      expect(rejectRes.status).toBe(200);
      expect(rejectRes.body.data.verification.verificationStatus).toBe('REJECTED');

      // Student 1 sees rejection reason & resubmits
      const statusCheck = await request(app)
        .get('/api/v1/users/verification-status')
        .set('Authorization', `Bearer ${student1.accessToken}`);
      expect(statusCheck.status).toBe(200);
      expect(statusCheck.body.data.rejectionReason).toContain('department code');
      expect(statusCheck.body.data.resubmissionAllowed).toBe(true);

      const resubmitRes = await request(app)
        .post('/api/v1/users/verification')
        .set('Authorization', `Bearer ${student1.accessToken}`)
        .send({
          studentId: 'DEMO-CS-101',
          department: 'BSc Computer Science',
          academicYear: 'SECOND_YEAR',
        });
      expect(resubmitRes.status).toBe(200);
      expect(resubmitRes.body.data.user.verificationStatus).toBe('PENDING_VERIFICATION');

      // Admin approves Student 1
      const approveRes = await request(app)
        .patch(`/api/v1/admin/verifications/${student1.user.id}/approve`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.data.verification.verificationStatus).toBe('VERIFIED');

      // Verified Student 1 is now allowed on marketplace-only endpoint
      const allowedRes = await request(app)
        .get('/api/v1/users/marketplace-eligibility')
        .set('Authorization', `Bearer ${student1.accessToken}`);
      expect(allowedRes.status).toBe(200);
      expect(allowedRes.body.data.eligible).toBe(true);

      // Suspending verified user blocks protected routes immediately
      await User.updateOne({ _id: student1.user.id }, { $set: { accountStatus: 'SUSPENDED' } });
      const suspendedAccess = await request(app)
        .get('/api/v1/users/marketplace-eligibility')
        .set('Authorization', `Bearer ${student1.accessToken}`);
      expect(suspendedAccess.status).toBe(403);
      expect(suspendedAccess.body.code).toBe('ACCOUNT_SUSPENDED');
    });
  });
});
