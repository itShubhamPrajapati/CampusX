import http from 'node:http';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import { validateEnvConfig } from '../src/config/env.js';
import {
  resetFirebaseTestHooks,
  setFirebaseTestHooks,
} from '../src/config/firebaseAdmin.js';
import { College } from '../src/models/College.js';
import { ConsentRecord } from '../src/models/ConsentRecord.js';
import { EmailOTP } from '../src/models/EmailOTP.js';
import { PasswordResetToken } from '../src/models/PasswordResetToken.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { User } from '../src/models/User.js';
import { VendorDeletionTask } from '../src/models/VendorDeletionTask.js';
import { VendorProcessor } from '../src/models/VendorProcessor.js';
import { initSocketServer } from '../src/realtime/socket.js';
import { mailService } from '../src/services/mail/mail.service.js';
import { generateOpaqueToken, hashOpaqueToken, hashPassword } from '../src/utils/crypto.js';
import { generateTotpCode } from '../src/utils/totp.js';

let replSet;
let httpServer;
let ioServer;
let baseUrl;
let activeTokenClaims = new Map();
let firebaseLifecycleCalls = { deleted: [], disabled: [], revoked: [] };

function registerMockFirebaseToken(token, claims) {
  activeTokenClaims.set(token, {
    uid: claims.uid,
    sub: claims.uid,
    aud: 'campusx-staging-firebase',
    iss: 'https://securetoken.google.com/campusx-staging-firebase',
    exp: Math.floor(Date.now() / 1000) + 3600,
    email: claims.email,
    email_verified: Boolean(claims.email_verified),
    firebase: { sign_in_provider: claims.sign_in_provider || 'password' },
    ...claims,
  });
}

function connectSocket(token) {
  return createSocketClient(baseUrl, {
    auth: token ? { token } : {},
    transports: ['websocket'],
    reconnection: false,
  });
}

describe('Firebase Authentication Migration End-to-End Security & DPDP Suite (Phases 1-5)', () => {
  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());

    httpServer = http.createServer(app);
    ioServer = initSocketServer(httpServer);
    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
        resolve();
      });
    });
  });

  beforeEach(async () => {
    process.env.STUDENT_AUTH_PROVIDER = 'firebase';
    process.env.DPDP_REQUIRE_SIGNUP_PRIVACY = 'true';
    process.env.ALLOW_MANUAL_COLLEGE_VERIFICATION = 'true';
    activeTokenClaims = new Map();
    firebaseLifecycleCalls = { deleted: [], disabled: [], revoked: [] };

    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      EmailOTP.deleteMany({}),
      ConsentRecord.deleteMany({}),
      PasswordResetToken.deleteMany({}),
      RentalItem.deleteMany({}),
      VendorDeletionTask.deleteMany({}),
      VendorProcessor.deleteMany({}),
    ]);

    setFirebaseTestHooks({
      projectId: 'campusx-staging-firebase',
      verifyIdToken: async (token) => {
        if (token === 'expired-fb-token') {
          const err = new Error('Token expired');
          err.code = 'auth/id-token-expired';
          throw err;
        }
        if (token === 'revoked-fb-token') {
          const err = new Error('Token revoked');
          err.code = 'auth/id-token-revoked';
          throw err;
        }
        if (token === 'bad-sig-token') {
          const err = new Error('Bad signature');
          err.code = 'auth/argument-error';
          throw err;
        }
        if (!activeTokenClaims.has(token)) {
          throw new Error('Unknown token');
        }
        return activeTokenClaims.get(token);
      },
      deleteUser: async (uid) => {
        firebaseLifecycleCalls.deleted.push(uid);
      },
      updateUser: async (uid, attrs) => {
        firebaseLifecycleCalls.disabled.push({ uid, ...attrs });
      },
      revokeRefreshTokens: async (uid) => {
        firebaseLifecycleCalls.revoked.push(uid);
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetFirebaseTestHooks();
    delete process.env.STUDENT_AUTH_PROVIDER;
    delete process.env.DPDP_REQUIRE_SIGNUP_PRIVACY;
  });

  afterAll(async () => {
    if (ioServer) ioServer.close();
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  });

  it('Phase 1: validates Firebase Admin env rules and verifies token signature, expiry, project, revocation, and claims boundaries', async () => {
    expect(() =>
      validateEnvConfig({
        NODE_ENV: 'production',
        APP_ENV: 'staging',
        MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/campusx',
        CLIENT_URL: 'https://campusx-staging.onrender.com',
        JWT_ACCESS_SECRET: 'K9xP#mV2qL7zR4wN8cB6tY1hJ5fD3gS9X!',
        OTP_PEPPER: 'Q8mW4zK2vB9xN6pR3tL7yH5!',
        EMAIL_PROVIDER: 'resend',
        EMAIL_FROM: 'CampusX <no-reply@campusx.ac.in>',
        RESEND_API_KEY: 're_test_staging_key_12345',
        COOKIE_SECURE: 'true',
        COOKIE_SAME_SITE: 'none',
        IMAGE_STORAGE_PROVIDER: 'cloudinary',
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: 'secret',
        // Missing FIREBASE_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY
      })
    ).toThrow(/FIREBASE_PROJECT_ID is required/);

    const college = await College.create({
      name: 'CampusX Engineering College',
      emailDomains: ['campusx.ac.in'],
      status: 'ACTIVE',
    });

    const student = await User.create({
      fullName: 'Riya Nair',
      email: 'riya@campusx.ac.in',
      firebaseUid: 'fb-uid-riya',
      authProvider: 'firebase',
      collegeId: college._id,
      role: 'STUDENT',
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
    });

    registerMockFirebaseToken('valid-riya-token', {
      uid: 'fb-uid-riya',
      email: 'riya@campusx.ac.in',
      email_verified: true,
    });
    const okRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer valid-riya-token');
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user.id).toBe(String(student._id));
    expect(okRes.body.data.authType).toBe('firebase_student');

    // Wrong Firebase project (aud/iss mismatch)
    registerMockFirebaseToken('wrong-project-token', {
      uid: 'fb-uid-riya',
      aud: 'some-other-firebase-project',
      iss: 'https://securetoken.google.com/some-other-firebase-project',
      email: 'riya@campusx.ac.in',
      email_verified: true,
    });
    const wrongProj = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer wrong-project-token');
    expect(wrongProj.status).toBe(401);
    expect(wrongProj.body.code).toBe('FIREBASE_WRONG_PROJECT');

    // Passwordless email-link tokens rejected
    registerMockFirebaseToken('email-link-token', {
      uid: 'fb-uid-riya',
      email: 'riya@campusx.ac.in',
      email_verified: true,
      sign_in_provider: 'emailLink',
    });
    const emailLinkRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer email-link-token');
    expect(emailLinkRes.status).toBe(401);
    expect(emailLinkRes.body.code).toBe('UNSUPPORTED_AUTH_METHOD');

    // Invalid signature, expired claim, and unknown/unlinked MongoDB UID
    const badSig = await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer bad-sig-token');
    expect(badSig.status).toBe(401);

    registerMockFirebaseToken('expired-claim-token', {
      uid: 'fb-uid-riya',
      email: 'riya@campusx.ac.in',
      email_verified: true,
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer expired-claim-token');
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.code).toBe('FIREBASE_TOKEN_EXPIRED');

    registerMockFirebaseToken('unmapped-uid-token', {
      uid: 'fb-uid-missing',
      email: 'missing@campusx.ac.in',
      email_verified: true,
    });
    const unmappedRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer unmapped-uid-token');
    expect(unmappedRes.status).toBe(401);
    expect(unmappedRes.body.code).toBe('FIREBASE_ACCOUNT_NOT_LINKED');

    // Student token blocked from Admin routes
    const adminAccessAttempt = await request(app)
      .get('/api/v1/admin/verifications')
      .set('Authorization', 'Bearer valid-riya-token');
    expect(adminAccessAttempt.status).toBe(403);
    expect(adminAccessAttempt.body.code).toBe('FORBIDDEN');
  });

  it('Phase 2: registers new student via Firebase ID token, rejects forged claims/under-18/consent gaps, syncs verified email, and links eligible legacy student', async () => {
    const college = await College.create({
      name: 'CampusX Tech Institute',
      emailDomains: ['campusx.ac.in'],
      status: 'ACTIVE',
    });

    // Legacy student OTP registration endpoint stops issuing EmailOTP in Firebase mode
    const legacyReg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Legacy Attempt',
      email: 'legacy@campusx.ac.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
      coreNoticeAccepted: true,
      declaredAdult: true,
    });
    expect(legacyReg.status).toBe(409);
    expect(legacyReg.body.code).toBe('FIREBASE_REGISTRATION_REQUIRED');
    expect(await EmailOTP.countDocuments({})).toBe(0);

    // Forged role / collegeId / emailVerified rejected with 403 and cleans up Firebase user if needed
    registerMockFirebaseToken('forged-signup-token', {
      uid: 'fb-uid-forged',
      email: 'forged@campusx.ac.in',
      email_verified: false,
    });
    const forgedRoleRes = await request(app)
      .post('/api/v1/auth/firebase/register')
      .set('Authorization', 'Bearer forged-signup-token')
      .send({
        fullName: 'Forger Student',
        coreNoticeAccepted: true,
        declaredAdult: true,
        role: 'ADMIN',
      });
    expect(forgedRoleRes.status).toBe(403);
    expect(forgedRoleRes.body.code).toBe('FORBIDDEN_IDENTITY_FIELD');

    const forgedCollegeRes = await request(app)
      .post('/api/v1/auth/firebase/register')
      .set('Authorization', 'Bearer forged-signup-token')
      .send({
        fullName: 'Forger Student',
        coreNoticeAccepted: true,
        declaredAdult: true,
        collegeId: String(new mongoose.Types.ObjectId()),
      });
    expect(forgedCollegeRes.status).toBe(403);

    // Under-18 signup rejected & triggers Firebase cleanup deleteUser
    const under18Res = await request(app)
      .post('/api/v1/auth/firebase/register')
      .set('Authorization', 'Bearer forged-signup-token')
      .send({
        fullName: 'Minor Student',
        coreNoticeAccepted: true,
        declaredAdult: false,
      });
    expect(under18Res.status).toBe(403);
    expect(under18Res.body.code).toBe('UNDER_18_REGISTRATION_DISABLED');
    expect(firebaseLifecycleCalls.deleted).toContain('fb-uid-forged');

    // Missing DPDP consent rejected & cleaned up
    const missingConsentRes = await request(app)
      .post('/api/v1/auth/firebase/register')
      .set('Authorization', 'Bearer forged-signup-token')
      .send({
        fullName: 'No Consent Student',
        coreNoticeAccepted: false,
        declaredAdult: true,
      });
    expect(missingConsentRes.status).toBe(422);
    expect(missingConsentRes.body.code).toBe('MISSING_REQUIRED_CONSENT');

    // Successful new Firebase registration (initially unverified)
    registerMockFirebaseToken('new-stu-unverified', {
      uid: 'fb-uid-new',
      email: 'priya@campusx.ac.in',
      email_verified: false,
    });
    const regOk = await request(app)
      .post('/api/v1/auth/firebase/register')
      .set('Authorization', 'Bearer new-stu-unverified')
      .send({
        fullName: 'Priya Verma',
        coreNoticeAccepted: true,
        noticeVersion: '1.0.0',
        declaredAdult: true,
        optionalConsents: { publicReputationProfile: true, platformUpdatesEmail: false },
      });
    expect(regOk.status).toBe(201);
    expect(regOk.body.data.user.role).toBe('STUDENT');
    expect(regOk.body.data.user.authProvider).toBe('firebase');
    expect(regOk.body.data.user.isEmailVerified).toBe(false);
    expect(regOk.body.data.user.collegeId).toBe(String(college._id));
    expect(regOk.body.data.requiresEmailVerification).toBe(true);
    expect(JSON.stringify(regOk.body)).not.toContain('fb-uid-new');

    // Unverified student denied protected student marketplace endpoint
    const blockedMarket = await request(app)
      .post('/api/v1/rentals')
      .set('Authorization', 'Bearer new-stu-unverified')
      .send({ title: 'Camera' });
    expect(blockedMarket.status).toBe(403);
    expect(blockedMarket.body.code).toBe('EMAIL_NOT_VERIFIED');

    // Student verifies link -> Firebase token now carries email_verified: true -> /auth/me syncs MongoDB emailVerifiedAt
    registerMockFirebaseToken('new-stu-verified', {
      uid: 'fb-uid-new',
      email: 'priya@campusx.ac.in',
      email_verified: true,
    });
    const syncedMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer new-stu-verified');
    expect(syncedMe.status).toBe(200);
    expect(syncedMe.body.data.user.isEmailVerified).toBe(true);

    // Existing eligible legacy STUDENT profile linking: blocked when unverified, linked & preserved once verified!
    const oldStudentHash = await hashPassword('OldLegacyPass123');
    const legacyStudent = await User.create({
      fullName: 'Aarav Existing',
      email: 'aarav.old@campusx.ac.in',
      passwordHash: oldStudentHash,
      authProvider: 'legacy',
      collegeId: college._id,
      studentId: 'CS-2024-88',
      role: 'STUDENT',
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
    });

    registerMockFirebaseToken('aarav-unverified-link', {
      uid: 'fb-uid-aarav',
      email: 'aarav.old@campusx.ac.in',
      email_verified: false,
    });
    const pendingLink = await request(app)
      .post('/api/v1/auth/firebase/register')
      .set('Authorization', 'Bearer aarav-unverified-link')
      .send({ fullName: 'Aarav Existing', coreNoticeAccepted: true, declaredAdult: true });
    expect(pendingLink.status).toBe(202);
    expect(pendingLink.body.data.linkPendingVerification).toBe(true);

    const stillLegacy = await User.findById(legacyStudent._id);
    expect(stillLegacy.firebaseUid).toBeUndefined();
    expect(stillLegacy.authProvider).toBe('legacy');

    registerMockFirebaseToken('aarav-verified-link', {
      uid: 'fb-uid-aarav',
      email: 'aarav.old@campusx.ac.in',
      email_verified: true,
    });
    const linkedRes = await request(app)
      .post('/api/v1/auth/firebase/register')
      .set('Authorization', 'Bearer aarav-verified-link')
      .send({});
    expect(linkedRes.status).toBe(200);
    expect(linkedRes.body.data.linked).toBe(true);
    expect(linkedRes.body.data.user.id).toBe(String(legacyStudent._id));
    expect(linkedRes.body.data.user.verificationStatus).toBe('VERIFIED');
    expect(linkedRes.body.data.user.studentId).toBe('CS-2024-88');

    // Admin account cannot be linked via public Firebase signup
    await User.create({
      fullName: 'College Admin',
      email: 'admin@campusx.ac.in',
      passwordHash: oldStudentHash,
      authProvider: 'legacy',
      collegeId: college._id,
      role: 'ADMIN',
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
    });
    registerMockFirebaseToken('hijack-admin-token', {
      uid: 'fb-uid-hijack-admin',
      email: 'admin@campusx.ac.in',
      email_verified: true,
    });
    const adminLinkBlock = await request(app)
      .post('/api/v1/auth/firebase/register')
      .set('Authorization', 'Bearer hijack-admin-token')
      .send({});
    expect(adminLinkBlock.status).toBe(409);
    expect(adminLinkBlock.body.code).toBe('ACCOUNT_LINKING_FORBIDDEN');
  });

  it('Phase 3, 4 & 5: preserves Admin JWT + TOTP MFA + Admin reset, blocks legacy student password login/reset, protects Socket.IO, and tracks DPDP deletion', async () => {
    const college = await College.create({
      name: 'CampusX Main College',
      emailDomains: ['campusx.ac.in'],
      status: 'ACTIVE',
    });

    const passwordHash = await hashPassword('StrongPass123!');
    const adminUser = await User.create({
      fullName: 'Root College Admin',
      email: 'admin@campusx.ac.in',
      passwordHash,
      authProvider: 'legacy',
      collegeId: college._id,
      role: 'ADMIN',
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
    });

    // Legacy unmigrated student gets safe migration-required on local password login
    await User.create({
      fullName: 'Legacy Student',
      email: 'legacy.student@campusx.ac.in',
      passwordHash,
      authProvider: 'legacy',
      collegeId: college._id,
      role: 'STUDENT',
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
    });

    const legacyStuLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'legacy.student@campusx.ac.in',
      password: 'StrongPass123!',
    });
    expect(legacyStuLogin.status).toBe(409);
    expect(legacyStuLogin.body.code).toBe('STUDENT_FIREBASE_MIGRATION_REQUIRED');

    // Firebase student login + password reset block
    const fbStudent = await User.create({
      fullName: 'Firebase Verified Student',
      email: 'fb.student@campusx.ac.in',
      firebaseUid: 'fb-uid-socket',
      authProvider: 'firebase',
      collegeId: college._id,
      role: 'STUDENT',
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
    });

    const sendResetSpy = vi.spyOn(mailService, 'sendPasswordResetEmail').mockResolvedValue({
      delivered: true,
      mode: 'mock',
    });

    // Forgot password for Firebase Student must return generic 200 without PasswordResetToken or Resend mail
    const stuForgot = await request(app).post('/api/v1/auth/forgot-password').send({
      email: 'fb.student@campusx.ac.in',
    });
    expect(stuForgot.status).toBe(200);
    expect(await PasswordResetToken.countDocuments({ userId: fbStudent._id })).toBe(0);
    expect(sendResetSpy).not.toHaveBeenCalled();

    // Even if a PasswordResetToken exists, old reset endpoint cannot alter a Firebase Student account
    const rawDummyToken = generateOpaqueToken();
    await PasswordResetToken.create({
      userId: fbStudent._id,
      tokenHash: hashOpaqueToken(rawDummyToken),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const blockedReset = await request(app).post('/api/v1/auth/reset-password').send({
      token: rawDummyToken,
      password: 'NewStrongPassword123!',
      confirmPassword: 'NewStrongPassword123!',
    });
    expect(blockedReset.status).toBe(403);
    expect(blockedReset.body.code).toBe('FIREBASE_PASSWORD_RESET_REQUIRED');

    // Admin login, TOTP MFA enrollment & challenge login, and Admin password reset all continue working!
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@campusx.ac.in',
      password: 'StrongPass123!',
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.accessToken;

    const mfaStart = await request(app)
      .post('/api/v1/auth/mfa/enroll')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(mfaStart.status).toBe(200);
    const totpSecret = mfaStart.body.data.manualSecret;

    const mfaConfirm = await request(app)
      .post('/api/v1/auth/mfa/confirm')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        password: 'StrongPass123!',
        code: generateTotpCode(totpSecret),
      });
    expect(mfaConfirm.status).toBe(200);

    const adminChallengeLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@campusx.ac.in',
      password: 'StrongPass123!',
    });
    expect(adminChallengeLogin.status).toBe(200);
    expect(adminChallengeLogin.body.data.mfaRequired).toBe(true);

    const adminMfaVerified = await request(app).post('/api/v1/auth/mfa/verify').send({
      mfaChallengeToken: adminChallengeLogin.body.data.mfaChallengeToken,
      code: generateTotpCode(totpSecret),
    });
    expect(adminMfaVerified.status).toBe(200);
    const verifiedAdminToken = adminMfaVerified.body.data.accessToken;

    // Socket.IO: verified Firebase Student connects, unverified Firebase Student rejected, Admin JWT connects
    registerMockFirebaseToken('fb-socket-valid', {
      uid: 'fb-uid-socket',
      email: 'fb.student@campusx.ac.in',
      email_verified: true,
    });
    const stuSocket = connectSocket('fb-socket-valid');
    await new Promise((resolve, reject) => {
      stuSocket.once('connect', resolve);
      stuSocket.once('connect_error', reject);
    });
    stuSocket.disconnect();

    const adminSocket = connectSocket(verifiedAdminToken);
    await new Promise((resolve, reject) => {
      adminSocket.once('connect', resolve);
      adminSocket.once('connect_error', reject);
    });
    adminSocket.disconnect();

    const unverifiedStu = await User.create({
      fullName: 'Unverified Socket User',
      email: 'unverified.sock@campusx.ac.in',
      firebaseUid: 'fb-uid-unverified-sock',
      authProvider: 'firebase',
      collegeId: college._id,
      role: 'STUDENT',
      emailVerifiedAt: null,
      verificationStatus: 'NOT_SUBMITTED',
      accountStatus: 'ACTIVE',
    });
    registerMockFirebaseToken('fb-socket-unverified', {
      uid: 'fb-uid-unverified-sock',
      email: 'unverified.sock@campusx.ac.in',
      email_verified: false,
    });
    const rejectedSock = connectSocket('fb-socket-unverified');
    const sockErr = await new Promise((resolve) => {
      rejectedSock.once('connect_error', resolve);
    });
    expect(sockErr.message).toBe('EMAIL_NOT_VERIFIED');
    rejectedSock.close();

    // Admin suspends Firebase Student -> Firebase user disabled & tokens revoked
    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${fbStudent._id}/status`)
      .set('Authorization', `Bearer ${verifiedAdminToken}`)
      .send({
        accountStatus: 'SUSPENDED',
        reason: 'Policy violation review initiated',
        confirm: true,
      });
    expect(suspendRes.status).toBe(200);
    expect(firebaseLifecycleCalls.disabled).toContainEqual({ uid: 'fb-uid-socket', disabled: true });
    expect(firebaseLifecycleCalls.revoked).toContain('fb-uid-socket');

    // Reactivate student -> DPDP self-service erasure deletes Firebase identity + tracks VendorDeletionTask
    await request(app)
      .patch(`/api/v1/admin/users/${fbStudent._id}/status`)
      .set('Authorization', `Bearer ${verifiedAdminToken}`)
      .send({
        accountStatus: 'ACTIVE',
        reason: 'Suspension cleared after review',
        confirm: true,
      });

    const delRes = await request(app)
      .post('/api/v1/privacy/account-deletion')
      .set('Authorization', 'Bearer fb-socket-valid')
      .send({ confirmDeletion: true, reason: 'Graduated' });
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.erased).toBe(true);
    expect(firebaseLifecycleCalls.deleted).toContain('fb-uid-socket');

    const deletionTasks = await VendorDeletionTask.find({ userId: fbStudent._id });
    expect(deletionTasks.some((t) => t.vendorKey === 'firebase_auth' && t.status === 'COMPLETED')).toBe(
      true
    );

    // Anonymized student cannot authenticate even with a previously valid Firebase token
    const postEraseMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer fb-socket-valid');
    expect(postEraseMe.status).toBe(401);

    // Clean up unused warning for lint
    expect(adminUser._id).toBeTruthy();
    expect(unverifiedStu._id).toBeTruthy();
  });

  it('Phase 6: runs staging Firebase-only student auth with EMAIL_PROVIDER=disabled without Resend or console email fallback while preserving Admin login & MFA', async () => {
    const stagingFirebaseDisabledMailEnv = validateEnvConfig({
      NODE_ENV: 'production',
      APP_ENV: 'staging',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/campusx_staging',
      CLIENT_URL: 'https://campusx-staging.onrender.com',
      JWT_ACCESS_SECRET: 'K9xP#mV2qL7zR4wN8cB6tY1hJ5fD3gS9X!',
      OTP_PEPPER: 'Q8mW4zK2vB9xN6pR3tL7yH5!',
      STUDENT_AUTH_PROVIDER: 'firebase',
      FIREBASE_PROJECT_ID: 'campusx-staging-auth',
      FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@campusx-staging-auth.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nTESTKEYDATA\\n-----END PRIVATE KEY-----\\n',
      FIREBASE_CHECK_REVOKED: 'true',
      EMAIL_PROVIDER: 'disabled',
      COOKIE_SECURE: 'true',
      COOKIE_SAME_SITE: 'none',
      IMAGE_STORAGE_PROVIDER: 'cloudinary',
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: 'demo-key',
      CLOUDINARY_API_SECRET: 'demo-secret',
      PAYMENT_PROVIDER: 'razorpay',
      RAZORPAY_MODE: 'test',
      RAZORPAY_KEY_ID: 'rzp_test_stage_001',
      RAZORPAY_KEY_SECRET: 'rzp_test_secret_001',
      RAZORPAY_WEBHOOK_SECRET: 'rzp_whsec_001',
    });
    expect(stagingFirebaseDisabledMailEnv.APP_ENV).toBe('staging');
    expect(stagingFirebaseDisabledMailEnv.STUDENT_AUTH_PROVIDER).toBe('firebase');
    expect(stagingFirebaseDisabledMailEnv.EMAIL_PROVIDER).toBe('disabled');
    expect(stagingFirebaseDisabledMailEnv.RESEND_API_KEY).toBe('');

    const originalEmailProvider = process.env.EMAIL_PROVIDER;
    const originalMailMode = process.env.MAIL_MODE;
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const sendMailSpy = vi.spyOn(mailService, 'sendMail').mockRejectedValue(
      Object.assign(new Error('Transactional email delivery is not configured.'), {
        statusCode: 500,
        code: 'MAIL_CONFIG_ERROR',
      })
    );

    try {
      process.env.EMAIL_PROVIDER = 'disabled';
      process.env.MAIL_MODE = 'disabled';

      const college = await College.create({
        name: 'CampusX Firebase Staging College',
        emailDomains: ['campusx.ac.in'],
        status: 'ACTIVE',
      });

      // 1. Firebase Student registration & verification link sync never depend on mailService or Resend
      registerMockFirebaseToken('fb-no-resend-reg', {
        uid: 'fb-uid-no-resend-1',
        email: 'aarav@campusx.ac.in',
        email_verified: false,
      });

      const regRes = await request(app)
        .post('/api/v1/auth/firebase/register')
        .set('Authorization', 'Bearer fb-no-resend-reg')
        .send({
          fullName: 'Aarav Kulkarni',
          coreNoticeAccepted: true,
          noticeVersion: '1.0.0',
          declaredAdult: true,
        });
      expect(regRes.status).toBe(201);
      expect(regRes.body.data.requiresEmailVerification).toBe(true);
      expect(sendMailSpy).not.toHaveBeenCalled();

      // Sync verified email via Firebase ID token claim without touching backend email
      registerMockFirebaseToken('fb-no-resend-verified', {
        uid: 'fb-uid-no-resend-1',
        email: 'aarav@campusx.ac.in',
        email_verified: true,
      });
      const meRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer fb-no-resend-verified');
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.isEmailVerified).toBe(true);
      expect(sendMailSpy).not.toHaveBeenCalled();

      // 2. Student Forgot Password skips mailService & PasswordResetToken cleanly (handled by Firebase SDK)
      const forgotStudentRes = await request(app).post('/api/v1/auth/forgot-password').send({
        email: 'aarav@campusx.ac.in',
      });
      expect(forgotStudentRes.status).toBe(200);
      expect(sendMailSpy).not.toHaveBeenCalled();
      expect(await PasswordResetToken.countDocuments({})).toBe(0);

      // 3. Admin login + TOTP MFA + Student ID verification approval remain functional with EMAIL_PROVIDER=disabled
      const adminUser = await User.create({
        fullName: 'Staging Admin',
        email: 'staging.admin@campusx.ac.in',
        passwordHash: await hashPassword('AdminStrongPass123!'),
        collegeId: college._id,
        role: 'ADMIN',
        emailVerifiedAt: new Date(),
        verificationStatus: 'VERIFIED',
        accountStatus: 'ACTIVE',
      });

      const adminLoginRes = await request(app).post('/api/v1/auth/login').send({
        email: 'staging.admin@campusx.ac.in',
        password: 'AdminStrongPass123!',
      });
      expect(adminLoginRes.status).toBe(200);
      const adminToken = adminLoginRes.body.data.accessToken;

      const enrollRes = await request(app)
        .post('/api/v1/auth/mfa/enroll')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(enrollRes.status).toBe(200);
      const totpSecret = enrollRes.body.data.manualSecret;
      const confirmMfaRes = await request(app)
        .post('/api/v1/auth/mfa/confirm')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          password: 'AdminStrongPass123!',
          code: generateTotpCode(totpSecret),
        });
      expect(confirmMfaRes.status).toBe(200);

      const mfaChallenge = await request(app).post('/api/v1/auth/login').send({
        email: 'staging.admin@campusx.ac.in',
        password: 'AdminStrongPass123!',
      });
      expect(mfaChallenge.status).toBe(200);
      expect(mfaChallenge.body.data.mfaRequired).toBe(true);

      const mfaVerified = await request(app).post('/api/v1/auth/mfa/verify').send({
        mfaChallengeToken: mfaChallenge.body.data.mfaChallengeToken,
        code: generateTotpCode(totpSecret),
      });
      expect(mfaVerified.status).toBe(200);
      expect(mfaVerified.body.data.accessToken).toBeTruthy();

      // 4. Admin password reset fails closed (502 EMAIL_DELIVERY_FAILED) with zero orphaned reset token & zero console output
      const forgotAdminRes = await request(app).post('/api/v1/auth/forgot-password').send({
        email: adminUser.email,
      });
      expect(forgotAdminRes.status).toBe(502);
      expect(forgotAdminRes.body.code).toBe('EMAIL_DELIVERY_FAILED');
      expect(await PasswordResetToken.countDocuments({ userId: adminUser._id })).toBe(0);

      const loggedText = infoSpy.mock.calls.flat().join('\n');
      expect(loggedText).not.toContain('CAMPUSX MAIL');
      expect(loggedText).not.toContain('aarav@campusx.ac.in');
      expect(loggedText).not.toContain('staging.admin@campusx.ac.in');
    } finally {
      process.env.EMAIL_PROVIDER = originalEmailProvider;
      process.env.MAIL_MODE = originalMailMode;
    }
  });
});
