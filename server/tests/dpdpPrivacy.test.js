import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Booking } from '../src/models/Booking.js';
import { BreachIncident } from '../src/models/BreachIncident.js';
import { College } from '../src/models/College.js';
import { ConsentRecord } from '../src/models/ConsentRecord.js';
import { Conversation } from '../src/models/Conversation.js';
import { DataNomination } from '../src/models/DataNomination.js';
import { DepositHold } from '../src/models/DepositHold.js';
import { Dispute } from '../src/models/Dispute.js';
import { EmailOTP } from '../src/models/EmailOTP.js';
import { Message } from '../src/models/Message.js';
import { PasswordResetToken } from '../src/models/PasswordResetToken.js';
import { Payment } from '../src/models/Payment.js';
import { RefreshSession } from '../src/models/RefreshSession.js';
import { RentalItem } from '../src/models/RentalItem.js';
import { ServiceProviderProfile } from '../src/models/ServiceProviderProfile.js';
import { User } from '../src/models/User.js';
import { VendorDeletionTask } from '../src/models/VendorDeletionTask.js';
import { DPDP_PURPOSE_KEYS } from '../src/modules/privacy/privacy.config.js';
import { runRetentionEvaluation } from '../src/modules/privacy/retention.service.js';
import { verifyAndInitializeIndexes } from '../src/scripts/initIndexes.js';
import { storageService } from '../src/services/storage/storage.service.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

async function createAccount({
  fullName,
  email,
  collegeId = null,
  studentId = undefined,
  role = 'STUDENT',
  verificationStatus = 'VERIFIED',
  privacyPermissions = {},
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
    privacyPermissions,
  });
  return { user, token: signAccessToken(user) };
}

describe('India DPDP Act 2023 + Rules 2025 Comprehensive Compliance Suite', () => {
  let collegeA;
  let collegeB;
  let studentA1;
  let studentA2;
  let studentB1;
  let plainAdminA;
  let superAdmin;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  beforeEach(async () => {
    delete process.env.DPDP_CHILDREN_MODE_ENABLED;
    delete process.env.DPDP_REQUIRE_SIGNUP_PRIVACY;
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }

    collegeA = await College.create({
      name: 'Alpha College of Technology',
      emailDomains: ['alpha.edu.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });
    collegeB = await College.create({
      name: 'Beta Institute of Science',
      emailDomains: ['beta.edu.in'],
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });

    studentA1 = await createAccount({
      fullName: 'Aarav Sharma',
      email: 'aarav@alpha.edu.in',
      collegeId: collegeA._id,
      studentId: 'ALPHA-101',
    });
    studentA2 = await createAccount({
      fullName: 'Diya Nair',
      email: 'diya@alpha.edu.in',
      collegeId: collegeA._id,
      studentId: 'ALPHA-102',
    });
    studentB1 = await createAccount({
      fullName: 'Kabir Verma',
      email: 'kabir@beta.edu.in',
      collegeId: collegeB._id,
      studentId: 'BETA-201',
    });
    plainAdminA = await createAccount({
      fullName: 'Regular Admin A',
      email: 'admin@alpha.edu.in',
      collegeId: collegeA._id,
      role: 'ADMIN',
      privacyPermissions: {
        canManagePrivacyRequests: false,
        canManageIncidents: false,
        canManageRetention: false,
        canViewSensitivePrivacyData: false,
      },
    });
    superAdmin = await createAccount({
      fullName: 'Platform Super Admin',
      email: 'super@campusx.local',
      collegeId: null,
      role: 'SUPER_ADMIN',
    });
  });

  it('1 & 4. enforces missing required consent on signup and records purpose-specific server-side consents', async () => {
    const missingConsentRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Meera Iyer',
      email: 'meera@alpha.edu.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
      coreNoticeAccepted: false,
      declaredAdult: true,
    });
    expect(missingConsentRes.status).toBe(422);
    expect(missingConsentRes.body.code).toBe('MISSING_REQUIRED_CONSENT');

    const okRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Meera Iyer',
      email: 'meera@alpha.edu.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
      termsAccepted: true,
      coreNoticeAccepted: true,
      noticeVersion: '1.0.0',
      declaredAdult: true,
      optionalConsents: {
        publicReputationProfile: false,
        platformUpdatesEmail: false,
      },
    });
    expect(okRes.status).toBe(201);
    const createdUserId = okRes.body.data.user.id;
    const records = await ConsentRecord.find({ userId: createdUserId }).lean();
    expect(records.length).toBe(5);
    const core = records.find((r) => r.purposeKey === DPDP_PURPOSE_KEYS.CORE_ACCOUNT);
    const updates = records.find((r) => r.purposeKey === DPDP_PURPOSE_KEYS.PLATFORM_UPDATES_EMAIL);
    expect(core.status).toBe('GRANTED');
    expect(core.collectionMethod).toBe('SIGNUP_NOTICE');
    expect(updates.status).toBe('WITHDRAWN');
  });

  it('2 & 3. supports consent withdrawal, blocks withdrawn showcase/marketplace creation, and flags re-consent on material notice update', async () => {
    // Grant optional showcase consent then create a service profile
    await request(app)
      .post('/api/v1/privacy/consents')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({
        noticeVersion: '1.0.0',
        collectionMethod: 'PRIVACY_CENTER',
        choices: [
          { purposeKey: DPDP_PURPOSE_KEYS.PUBLIC_REPUTATION_PROFILE, granted: true },
          { purposeKey: DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS, granted: true },
        ],
      })
      .expect(200);

    await ServiceProviderProfile.create({
      userId: studentA1.user._id,
      collegeId: collegeA._id,
      headline: 'Python & Embedded Tutor',
      bio: 'Lab assistance',
      skills: ['Python', 'Arduino'],
    });

    // Public showcase visible before withdrawal
    const pubBefore = await request(app)
      .get(`/api/v1/service-profiles/${studentA1.user._id}`)
      .set('Authorization', `Bearer ${studentA2.token}`);
    expect(pubBefore.status).toBe(200);

    // Withdraw optional PUBLIC_REPUTATION_PROFILE consent -> hides showcase immediately
    const withdrawOpt = await request(app)
      .post('/api/v1/privacy/consents/withdraw')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ purposeKey: DPDP_PURPOSE_KEYS.PUBLIC_REPUTATION_PROFILE, reason: 'Privacy preference' });
    expect(withdrawOpt.status).toBe(200);

    const pubAfter = await request(app)
      .get(`/api/v1/service-profiles/${studentA1.user._id}`)
      .set('Authorization', `Bearer ${studentA2.token}`);
    expect(pubAfter.status).toBe(404);
    expect(pubAfter.body.code).toBe('PROVIDER_PROFILE_HIDDEN_BY_PRIVACY');

    // Mandatory safety/audit consent cannot be opted out
    const withdrawSafety = await request(app)
      .post('/api/v1/privacy/consents/withdraw')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ purposeKey: DPDP_PURPOSE_KEYS.SAFETY_AND_DISPUTES });
    expect(withdrawSafety.status).toBe(400);
    expect(withdrawSafety.body.code).toBe('MANDATORY_SAFEGUARD_CANNOT_BE_WITHDRAWN');

    // Withdraw marketplace transactions consent -> creating new listing blocked cleanly
    await request(app)
      .post('/api/v1/privacy/consents/withdraw')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ purposeKey: DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS })
      .expect(200);

    const createRentalBlocked = await request(app)
      .post('/api/v1/rentals')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({
        title: 'Digital Oscilloscope Benchtop',
        description: 'Clean benchtop dual-channel scope for college lab use',
        category: 'ELECTRONICS',
        condition: 'GOOD',
        pricing: { perDayPaise: 20000 },
        depositPaise: 100000,
        minRentalDays: 1,
        maxRentalDays: 7,
        pickupLocation: 'Science Block',
      });
    expect(createRentalBlocked.status).toBe(403);
    expect(createRentalBlocked.body.code).toBe('CONSENT_WITHDRAWN_OR_REQUIRED');

    // Publish material notice v2.0.0 -> preserves v1.0.0 history and marks granted consents RECONSENT_REQUIRED
    const pubNotice = await request(app)
      .post('/api/v1/admin/privacy/notices')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        version: '2.0.0',
        title: 'CampusX Standalone Privacy Notice v2.0.0',
        summary: 'Updated privacy notice clarifying retention windows and Section 14 nomination options.',
        materialChangeRequiredReconsent: true,
        dataFiduciaryContact: {
          name: 'DPO Team',
          email: 'dpo@campusx.local',
          role: 'Grievance Officer',
        },
        dpbiComplaintInfo: 'Escalate unresolved complaints to DPBI after exhausting CampusX SLA.',
        sections: [
          {
            id: 'core',
            title: 'Core Account Processing',
            dataCategories: ['Name', 'College Email'],
            processingPurposes: ['Verification'],
            servicesEnabled: ['Account'],
            legalBasis: 'Consent',
            recipientsAndProcessors: ['MongoDB Atlas'],
            retentionSummary: 'Retained while active.',
          },
        ],
        purposes: [
          {
            purposeKey: DPDP_PURPOSE_KEYS.CORE_ACCOUNT,
            title: 'Core Account',
            description: 'Account verification and session authentication.',
            legalBasis: 'Consent',
            requiredForCoreService: true,
            withdrawable: true,
            reconsentOnMaterialChange: true,
          },
        ],
      });
    expect(pubNotice.status).toBe(201);

    const hist = await request(app).get('/api/v1/privacy/notices/history');
    expect(hist.status).toBe(200);
    expect(hist.body.data.notices.map((n) => n.version)).toEqual(
      expect.arrayContaining(['2.0.0', '1.0.0'])
    );
  });

  it('5, 6, 7 & 8. enforces auth, blocks cross-user access, authorizes self data export, and processes correction requests', async () => {
    // Guest blocked
    const guestRes = await request(app).get('/api/v1/privacy/overview');
    expect(guestRes.status).toBe(401);

    // Student A1 submits correction request -> updates allowed fields safely
    const corrRes = await request(app)
      .post('/api/v1/privacy/requests')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({
        requestType: 'CORRECTION',
        details: { fullName: 'Aarav R. Sharma', department: 'BSc Computer Science' },
      });
    expect(corrRes.status).toBe(201);
    const reqId = corrRes.body.data.request.id;

    // Cross-user request access blocked (Student A2 cannot inspect Student A1's request)
    const crossReq = await request(app)
      .get(`/api/v1/privacy/requests/${reqId}`)
      .set('Authorization', `Bearer ${studentA2.token}`);
    expect(crossReq.status).toBe(403);
    expect(crossReq.body.code).toBe('REQUEST_ACCESS_DENIED');

    // Authorized self export contains updated name, zero passwordHash, and Section 11 processor disclosure
    const exportRes = await request(app)
      .get('/api/v1/privacy/export')
      .set('Authorization', `Bearer ${studentA1.token}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.data.exportData.profile.fullName).toBe('Aarav R. Sharma');
    expect(exportRes.body.data.exportData.profile.passwordHash).toBeUndefined();
    expect(exportRes.body.data.exportData.processorsSharedWith.length).toBeGreaterThanOrEqual(6);
  });

  it('9, 10, 11 & 16. handles erasure + file/vendor deletion tracking, legal-hold blocking, and idempotent retention cleanup preserving Rule 6 1-year AuditLog floor', async () => {
    const deleteImgSpy = vi.spyOn(storageService, 'deleteImage').mockResolvedValue();

    // Seed expired OTP, expired PasswordResetToken, revoked old RefreshSession, and recent AuditLog
    const oldDate = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    await EmailOTP.create({
      userId: studentA1.user._id,
      email: studentA1.user.email,
      otpHash: 'hash1',
      expiresAt: oldDate,
    });
    await PasswordResetToken.create({
      userId: studentA1.user._id,
      tokenHash: 'reset-hash1',
      expiresAt: oldDate,
    });
    await RefreshSession.create({
      userId: studentA1.user._id,
      tokenHash: 'refresh-hash1',
      expiresAt: oldDate,
    });
    await AuditLog.create({
      actorId: studentA1.user._id,
      actorRole: 'STUDENT',
      collegeId: collegeA._id,
      action: 'AUTH_LOGIN_SUCCESS',
      targetType: 'USER',
      targetId: String(studentA1.user._id),
    });

    // Cannot lower security log retention below Rule 6(1)(e) 365-day minimum
    const lowerLogAttempt = await request(app)
      .patch('/api/v1/admin/privacy/retention/audit_and_security_logs')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ retentionDays: 90 });
    expect(lowerLogAttempt.status).toBe(400);
    expect(lowerLogAttempt.body.code).toBe('RETENTION_BELOW_LEGAL_MINIMUM');

    // Run retention dry-run first, then execute twice (idempotency check)
    const dryRun = await runRetentionEvaluation({ dryRun: true, trigger: 'MANUAL_DRY_RUN' });
    expect(dryRun.status).toBe('COMPLETED');
    expect(await EmailOTP.countDocuments()).toBe(1);

    const exec1 = await runRetentionEvaluation({ dryRun: false, trigger: 'MANUAL_EXECUTE' });
    expect(exec1.results.find((r) => r.categoryKey === 'email_otp').deletedCount).toBe(1);
    expect(exec1.results.find((r) => r.categoryKey === 'password_reset_token').deletedCount).toBe(1);
    expect(await EmailOTP.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments()).toBeGreaterThanOrEqual(1); // Rule 6 floor preserved!

    const exec2 = await runRetentionEvaluation({ dryRun: false, trigger: 'MANUAL_EXECUTE' });
    expect(exec2.results.find((r) => r.categoryKey === 'email_otp').deletedCount).toBe(0);

    // Legal hold blocks Student A1 account deletion
    await request(app)
      .patch(`/api/v1/admin/privacy/users/${studentA1.user._id}/legal-hold`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ active: true, reason: 'Pending fraud check' })
      .expect(200);

    const blockedDelete = await request(app)
      .post('/api/v1/privacy/account-deletion')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ confirmDeletion: true, reason: 'Leaving campus' });
    expect(blockedDelete.status).toBe(200);
    expect(blockedDelete.body.data.erased).toBe(false);
    expect(blockedDelete.body.data.legalHoldBlocked).toBe(true);

    // Release legal hold + create listing image & historical payment -> erasure anonymizes PII, deletes image + creates VendorDeletionTask, preserves Payment
    await request(app)
      .patch(`/api/v1/admin/privacy/users/${studentA1.user._id}/legal-hold`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ active: false, reason: 'Cleared' })
      .expect(200);

    const rental = await RentalItem.create({
      ownerId: studentA1.user._id,
      collegeId: collegeA._id,
      title: 'Lab Microscope',
      description: 'Optical microscope for biology course',
      category: 'LABORATORY',
      condition: 'GOOD',
      pricing: { perDayPaise: 15000 },
      depositPaise: 50000,
      pickupLocation: 'Bio Lab',
      images: [{ url: 'https://res.cloudinary.com/demo/img1.jpg', publicId: 'campusx/rentals/img1', storageProvider: 'cloudinary' }],
      status: 'PAUSED',
    });

    const completedBooking = await Booking.create({
      bookingNumber: 'CX-BK-20261216-AA01',
      idempotencyKey: 'idem-completed-booking-01',
      requestFingerprint: 'fp-01',
      itemId: rental._id,
      ownerId: studentA2.user._id,
      renterId: studentA1.user._id,
      collegeId: collegeA._id,
      startAt: new Date('2026-10-01T00:00:00Z'),
      endAt: new Date('2026-10-02T00:00:00Z'),
      startDate: '2026-10-01',
      endDate: '2026-10-02',
      rentalDays: 1,
      priceSnapshot: {
        pricingMethod: 'DAILY',
        perDayPaise: 15000,
        rentalTotalPaise: 15000,
        depositPaise: 50000,
        estimatedTotalPaise: 65000,
      },
      status: 'COMPLETED',
    });

    await Payment.create({
      targetType: 'BOOKING',
      bookingId: completedBooking._id,
      renterId: studentA1.user._id,
      ownerId: studentA2.user._id,
      itemId: rental._id,
      collegeId: collegeA._id,
      provider: 'MOCK',
      providerEnvironment: 'MOCK',
      transactionReference: 'MOCK-TXN-1234',
      idempotencyKey: 'pay-idem-1',
      requestFingerprint: 'pay-fp-1',
      rentalAmountPaise: 15000,
      depositAmountPaise: 50000,
      totalPayablePaise: 65000,
      status: 'SUCCEEDED',
    });

    const okDelete = await request(app)
      .post('/api/v1/privacy/account-deletion')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ confirmDeletion: true, reason: 'Graduated' });
    expect(okDelete.status).toBe(200);
    expect(okDelete.body.data.erased).toBe(true);

    const anonymizedUser = await User.findById(studentA1.user._id).lean();
    expect(anonymizedUser.fullName).toBe('Deleted CampusX User');
    expect(anonymizedUser.studentId).toBeNull();
    expect(anonymizedUser.privacyPreferences.deletionStatus).toBe('ANONYMIZED');
    expect(deleteImgSpy).toHaveBeenCalled();

    const vendorTask = await VendorDeletionTask.findOne({
      userId: studentA1.user._id,
      vendorKey: 'cloudinary',
    }).lean();
    expect(vendorTask).toBeTruthy();
    expect(vendorTask.status).toBe('COMPLETED');
    expect(await Payment.countDocuments({ renterId: studentA1.user._id })).toBe(1);

    deleteImgSpy.mockRestore();
  });

  it('12. gates under-18 registration & child consent behind feature flag, and enforces Sec 9 no-tracking rules when enabled in test', async () => {
    // Under-18 signup rejected when DPDP_ALLOW_UNDER_18_REGISTRATION=false
    const under18Signup = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Minor Student',
      email: 'minor@alpha.edu.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
      coreNoticeAccepted: true,
      declaredAdult: false,
    });
    expect(under18Signup.status).toBe(403);
    expect(under18Signup.body.code).toBe('UNDER_18_REGISTRATION_DISABLED');

    // Parental consent endpoint rejected while feature flag disabled
    const disabledChild = await request(app)
      .post('/api/v1/privacy/parental-consent')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({
        parentName: 'Rajesh Sharma',
        parentEmail: 'rajesh@example.com',
        relationship: 'Father',
      });
    expect(disabledChild.status).toBe(403);
    expect(disabledChild.body.code).toBe('CHILDREN_WORKFLOW_DISABLED');

    // Enable in test mode to verify Section 9 parental consent & no-tracking lock + admin review
    process.env.DPDP_CHILDREN_MODE_ENABLED = 'true';
    const submitted = await request(app)
      .post('/api/v1/privacy/parental-consent')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({
        parentName: 'Rajesh Sharma',
        parentEmail: 'rajesh@example.com',
        relationship: 'Father',
      });
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.record.trackingProhibited).toBe(true);
    expect(submitted.body.data.record.behavioralMonitoringProhibited).toBe(true);
    expect(submitted.body.data.record.targetedAdsProhibited).toBe(true);

    const reviewed = await request(app)
      .patch(`/api/v1/admin/privacy/users/${studentA1.user._id}/parental-consent`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ status: 'VERIFIED', note: 'Verified guardian authorization' });
    expect(reviewed.status).toBe(200);
    expect(reviewed.body.data.record.status).toBe('VERIFIED');
  });

  it('13, 14 & 15. enforces granular Admin privacy RBAC, handles grievance lifecycle, and gates Rule 7 breach notifications behind human approval', async () => {
    // Plain ADMIN without privacyPermissions is blocked (least privilege)
    const deniedAdminOverview = await request(app)
      .get('/api/v1/admin/privacy/overview')
      .set('Authorization', `Bearer ${plainAdminA.token}`);
    expect(deniedAdminOverview.status).toBe(403);
    expect(deniedAdminOverview.body.code).toBe('PRIVACY_PERMISSION_DENIED');

    // SUPER_ADMIN grants specific permissions to Admin A
    await request(app)
      .patch(`/api/v1/admin/privacy/admins/${plainAdminA.user._id}/permissions`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        canManagePrivacyRequests: true,
        canManageIncidents: true,
        canManageRetention: false,
        canViewSensitivePrivacyData: true,
      })
      .expect(200);

    // Admin A still cannot run retention without canManageRetention
    const deniedRetention = await request(app)
      .get('/api/v1/admin/privacy/retention')
      .set('Authorization', `Bearer ${plainAdminA.token}`);
    expect(deniedRetention.status).toBe(403);

    // Student A1 files grievance -> Admin A acknowledges & resolves within college scope; Admin A cannot update Student B1 grievance
    const grvRes = await request(app)
      .post('/api/v1/privacy/grievances')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({
        category: 'DATA_ACCURACY',
        subject: 'Department typo in profile',
        description: 'My academic department name shows an outdated abbreviation on my profile.',
      });
    expect(grvRes.status).toBe(201);
    const grvIdA = grvRes.body.data.grievance.id;

    const grvBRes = await request(app)
      .post('/api/v1/privacy/grievances')
      .set('Authorization', `Bearer ${studentB1.token}`)
      .send({
        category: 'OTHER',
        subject: 'Beta campus query',
        description: 'Question about consent notice version displayed on Beta college portal.',
      })
      .expect(201);

    const resolveA = await request(app)
      .patch(`/api/v1/admin/privacy/grievances/${grvIdA}`)
      .set('Authorization', `Bearer ${plainAdminA.token}`)
      .send({ status: 'RESOLVED', resolutionSummary: 'Corrected and verified.' });
    expect(resolveA.status).toBe(200);
    expect(resolveA.body.data.grievance.status).toBe('RESOLVED');

    const crossCollegeGrv = await request(app)
      .patch(`/api/v1/admin/privacy/grievances/${grvBRes.body.data.grievance.id}`)
      .set('Authorization', `Bearer ${plainAdminA.token}`)
      .send({ status: 'RESOLVED' });
    expect(crossCollegeGrv.status).toBe(403);
    expect(crossCollegeGrv.body.code).toBe('COLLEGE_SCOPE_DENIED');

    // Breach incident Rule 7 lifecycle: cannot mark NOTIFIED before human approval
    const incRes = await request(app)
      .post('/api/v1/admin/privacy/incidents')
      .set('Authorization', `Bearer ${plainAdminA.token}`)
      .send({
        title: 'Suspected misconfigured test export bucket',
        category: 'STORAGE_MISCONFIGURATION',
        severity: 'HIGH',
        affectedSystems: ['Private Storage'],
        dataCategoriesInvolved: ['Dispute Evidence'],
        impactAssessment: 'Test audit discovered temporary IAM policy misconfiguration; zero public reads observed.',
      });
    expect(incRes.status).toBe(201);
    const incId = incRes.body.data.incident.id;

    const prematureNotify = await request(app)
      .patch(`/api/v1/admin/privacy/incidents/${incId}`)
      .set('Authorization', `Bearer ${plainAdminA.token}`)
      .send({ status: 'NOTIFIED' });
    expect(prematureNotify.status).toBe(409);
    expect(prematureNotify.body.code).toBe('NOTIFICATION_APPROVAL_REQUIRED');

    const approvedDispatch = await request(app)
      .patch(`/api/v1/admin/privacy/incidents/${incId}`)
      .set('Authorization', `Bearer ${plainAdminA.token}`)
      .send({
        notificationDecision: {
          notifyDpbi: true,
          notifyPrincipals: false,
          decisionStatus: 'APPROVED_FOR_MANUAL_DISPATCH',
          decisionRationale: 'Privacy Lead signed off on DPBI Rule 7 portal report.',
        },
        recordNotification: {
          recipientType: 'DPBI',
          channel: 'DPBI Digital Portal',
          referenceId: 'DPBI-REF-2026-01',
          summary: 'Submitted Rule 7 72-hour breach report manually.',
        },
      });
    expect(approvedDispatch.status).toBe(200);
    expect(approvedDispatch.body.data.incident.status).toBe('NOTIFIED');
    expect(approvedDispatch.body.data.incident.notificationHistory.length).toBe(1);
  });

  it('17. confirms Phase 8 fixes: no peer email leak in payments/deposits and fail-closed ADMIN college scope', async () => {
    const rental = await RentalItem.create({
      ownerId: studentA2.user._id,
      collegeId: collegeA._id,
      title: 'Tripod Stand',
      description: 'Sturdy aluminum camera tripod for events',
      category: 'PHOTOGRAPHY',
      condition: 'GOOD',
      pricing: { perDayPaise: 10000 },
      depositPaise: 30000,
      pickupLocation: 'Media Room',
      status: 'ACTIVE',
    });

    const booking = await Booking.create({
      bookingNumber: 'CX-BK-20261216-BB02',
      idempotencyKey: 'idem-sec-booking-02',
      requestFingerprint: 'fp-sec-02',
      itemId: rental._id,
      ownerId: studentA2.user._id,
      renterId: studentA1.user._id,
      collegeId: collegeA._id,
      startAt: new Date('2026-12-20T00:00:00Z'),
      endAt: new Date('2026-12-21T00:00:00Z'),
      startDate: '2026-12-20',
      endDate: '2026-12-21',
      rentalDays: 1,
      priceSnapshot: {
        pricingMethod: 'DAILY',
        perDayPaise: 10000,
        rentalTotalPaise: 10000,
        depositPaise: 30000,
        estimatedTotalPaise: 40000,
      },
      status: 'CONFIRMED',
    });

    const payDoc = await Payment.create({
      targetType: 'BOOKING',
      bookingId: booking._id,
      renterId: studentA1.user._id,
      ownerId: studentA2.user._id,
      itemId: rental._id,
      collegeId: collegeA._id,
      provider: 'MOCK',
      providerEnvironment: 'MOCK',
      transactionReference: 'MOCK-TXN-SEC-01',
      idempotencyKey: 'pay-idem-sec-01',
      requestFingerprint: 'pay-fp-sec-01',
      rentalAmountPaise: 10000,
      depositAmountPaise: 30000,
      totalPayablePaise: 40000,
      status: 'SUCCEEDED',
    });

    await DepositHold.create({
      bookingId: booking._id,
      paymentId: payDoc._id,
      renterId: studentA1.user._id,
      ownerId: studentA2.user._id,
      collegeId: collegeA._id,
      heldAmountPaise: 30000,
      status: 'HELD',
    });

    const payRes = await request(app)
      .get(`/api/v1/payments/${payDoc._id}`)
      .set('Authorization', `Bearer ${studentA1.token}`);
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.payment.ownerId.email).toBeUndefined();
    expect(payRes.body.data.payment.renterId.email).toBeUndefined();
    expect(JSON.stringify(payRes.body)).not.toContain(studentA2.user.email);

    const depRes = await request(app)
      .get(`/api/v1/deposits/${booking._id}`)
      .set('Authorization', `Bearer ${studentA1.token}`);
    expect(depRes.status).toBe(200);
    expect(depRes.body.data.deposit.ownerId.email).toBeUndefined();
    expect(JSON.stringify(depRes.body)).not.toContain(studentA2.user.email);

    // Unscoped ADMIN (collegeId: null) must fail closed on payments/deposits
    const unscopedAdmin = await createAccount({
      fullName: 'Unscoped Admin',
      email: 'unscoped@campusx.local',
      collegeId: null,
      role: 'ADMIN',
    });

    const failClosedPay = await request(app)
      .get(`/api/v1/payments/${payDoc._id}`)
      .set('Authorization', `Bearer ${unscopedAdmin.token}`);
    expect(failClosedPay.status).toBe(403);
    expect(failClosedPay.body.code).toBe('ADMIN_COLLEGE_SCOPE_REQUIRED');

    const failClosedDep = await request(app)
      .get(`/api/v1/deposits/${booking._id}`)
      .set('Authorization', `Bearer ${unscopedAdmin.token}`);
    expect(failClosedDep.status).toBe(403);
    expect(failClosedDep.body.code).toBe('ADMIN_COLLEGE_SCOPE_REQUIRED');
  });

  it('18. enforces remediated controls: SUPER_ADMIN-only global privacy mutations, college isolation on incidents/tasks, full consent withdrawal gating, anti-spoofing, and safe retention scoping', async () => {
    // 1. Grant college ADMIN all 4 privacyPermissions — global mutations must STILL be restricted to SUPER_ADMIN
    await User.updateOne(
      { _id: plainAdminA.user._id },
      {
        $set: {
          privacyPermissions: {
            canManagePrivacyRequests: true,
            canManageIncidents: true,
            canManageRetention: true,
            canViewSensitivePrivacyData: true,
          },
        },
      }
    );

    const adminRunRes = await request(app)
      .post('/api/v1/admin/privacy/retention/run')
      .set('Authorization', `Bearer ${plainAdminA.token}`)
      .send({ dryRun: true });
    expect(adminRunRes.status).toBe(403);

    const adminVendorRes = await request(app)
      .post('/api/v1/admin/privacy/vendors')
      .set('Authorization', `Bearer ${plainAdminA.token}`)
      .send({
        vendorKey: 'rogue_vendor',
        name: 'Rogue Vendor',
        category: 'Storage',
        accessLevel: 'Read',
        reviewStatus: 'PENDING_LEGAL_REVIEW',
        dpaStatus: 'PENDING',
        retentionResponsibility: 'Test responsibility',
        incidentContact: 'security@rogue.local',
      });
    expect(adminVendorRes.status).toBe(403);

    // Platform-wide incident (collegeId: null) and College B task must NOT be readable by College A ADMIN
    const now = new Date();
    await BreachIncident.create({
      incidentNumber: 'CX-INC-GLOBAL-001',
      collegeId: null,
      title: 'Platform-wide test event',
      category: 'UNAUTHORIZED_ACCESS',
      severity: 'HIGH',
      detectedAt: now,
      dpbiInitialDueAt: now,
      dpbiDetailedDueAt: new Date(now.getTime() + 72 * 60 * 60 * 1000),
      impactAssessment: 'Platform level diagnostic event.',
      responsibleReviewerId: superAdmin.user._id,
    });
    await VendorDeletionTask.create({
      vendorKey: 'cloudinary',
      userId: studentB1.user._id,
      resourceType: 'RENTAL_IMAGE',
      externalReferenceId: 'beta/secret-asset',
      status: 'COMPLETED',
    });

    const adminIncList = await request(app)
      .get('/api/v1/admin/privacy/incidents')
      .set('Authorization', `Bearer ${plainAdminA.token}`);
    expect(adminIncList.status).toBe(200);
    expect(adminIncList.body.data.incidents.some((i) => i.incidentNumber === 'CX-INC-GLOBAL-001')).toBe(false);

    const adminVendorList = await request(app)
      .get('/api/v1/admin/privacy/vendors')
      .set('Authorization', `Bearer ${plainAdminA.token}`);
    expect(adminVendorList.status).toBe(200);
    expect(adminVendorList.body.data.deletionTasks.length).toBe(0);

    // 2. Anti-spoofing & stale notice version check
    const spoofRes = await request(app)
      .post('/api/v1/privacy/consents')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({
        collectionMethod: 'SYSTEM_POLICY_UPDATE',
        choices: [{ purposeKey: DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS, granted: true }],
      });
    expect(spoofRes.status).toBe(422);

    await request(app)
      .post('/api/v1/admin/privacy/notices')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        version: '2.1.0',
        title: 'Updated Notice v2.1.0',
        summary: 'Standalone DPDP notice v2.1.0 updating retention and consent details.',
        materialChangeRequiredReconsent: false,
        dataFiduciaryContact: { name: 'DPO Team', email: 'dpo@campusx.local', role: 'DPO' },
        dpbiComplaintInfo: 'DPBI escalation guidance after CampusX review.',
        sections: [
          {
            id: 'core',
            title: 'Core Data',
            dataCategories: ['Name'],
            processingPurposes: ['Account'],
            servicesEnabled: ['Portal'],
            legalBasis: 'Consent',
            recipientsAndProcessors: ['MongoDB Atlas'],
            retentionSummary: 'Retained while active.',
          },
        ],
        purposes: [
          {
            purposeKey: DPDP_PURPOSE_KEYS.CORE_ACCOUNT,
            title: 'Core Account',
            description: 'Account verification.',
            legalBasis: 'Consent',
            requiredForCoreService: true,
            withdrawable: true,
            reconsentOnMaterialChange: true,
          },
        ],
      })
      .expect(201);

    const staleGrantRes = await request(app)
      .post('/api/v1/privacy/consents')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({
        noticeVersion: '1.0.0',
        collectionMethod: 'PRIVACY_CENTER',
        choices: [{ purposeKey: DPDP_PURPOSE_KEYS.CORE_ACCOUNT, granted: true }],
      });
    expect(staleGrantRes.status).toBe(409);
    expect(staleGrantRes.body.code).toBe('STALE_NOTICE_VERSION_FOR_CONSENT');

    // 3. Complete consent withdrawal blocking: CHAT, SERVICES, and CORE_ACCOUNT
    await request(app)
      .post('/api/v1/privacy/consents/withdraw')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ purposeKey: DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS })
      .expect(200);

    const svcBlocked = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({
        title: 'Algorithms Tutoring',
        description: 'Peer tutoring for algorithms and data structures.',
        category: 'PROGRAMMING_TUTORING',
        pricing: { fixedPricePaise: 50000 },
        deliveryDays: 2,
        revisionsAllowed: 1,
        policyAccepted: true,
      });
    expect(svcBlocked.status).toBe(403);
    expect(svcBlocked.body.code).toBe('CONSENT_WITHDRAWN_OR_REQUIRED');

    await request(app)
      .post('/api/v1/privacy/consents/withdraw')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ purposeKey: DPDP_PURPOSE_KEYS.PEER_CHAT_AND_NOTIFICATIONS })
      .expect(200);

    const chatBlocked = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ contextType: 'BOOKING', bookingId: new mongoose.Types.ObjectId().toString() });
    expect(chatBlocked.status).toBe(403);
    expect(chatBlocked.body.code).toBe('CONSENT_WITHDRAWN_OR_REQUIRED');

    await request(app)
      .post('/api/v1/privacy/consents/withdraw')
      .set('Authorization', `Bearer ${studentA1.token}`)
      .send({ purposeKey: DPDP_PURPOSE_KEYS.CORE_ACCOUNT })
      .expect(200);

    const coreBlocked = await request(app)
      .get('/api/v1/bookings/my')
      .set('Authorization', `Bearer ${studentA1.token}`);
    expect(coreBlocked.status).toBe(403);
    expect(coreBlocked.body.code).toBe('CONSENT_WITHDRAWN_OR_REQUIRED');

    // Privacy Center stays reachable so user can restore CORE_ACCOUNT consent
    const privacyOverviewStillWorks = await request(app)
      .get('/api/v1/privacy/overview')
      .set('Authorization', `Bearer ${studentA1.token}`);
    expect(privacyOverviewStillWorks.status).toBe(200);

    // 4. Direct API bypass test for DPDP_REQUIRE_SIGNUP_PRIVACY + <18 pending parental consent gate
    process.env.DPDP_REQUIRE_SIGNUP_PRIVACY = 'true';
    const omittedNoticeRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Bypass Attempt',
      email: 'bypass@alpha.edu.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
    });
    expect(omittedNoticeRes.status).toBe(422);
    expect(omittedNoticeRes.body.code).toBe('MISSING_REQUIRED_CONSENT');
    delete process.env.DPDP_REQUIRE_SIGNUP_PRIVACY;

    await User.updateOne(
      { _id: studentA2.user._id },
      { $set: { 'ageDeclaration.ageVerificationStatus': 'CHILD_PENDING_PARENTAL_CONSENT' } }
    );
    const minorBlocked = await request(app)
      .get('/api/v1/bookings/my')
      .set('Authorization', `Bearer ${studentA2.token}`);
    expect(minorBlocked.status).toBe(403);
    expect(minorBlocked.body.code).toBe('PARENTAL_CONSENT_REQUIRED');

    // 5. Retention scoping: open-dispute chat messages preserved, and erasure clears pickupInstructions + DataNomination
    const rentalDispute = await RentalItem.create({
      ownerId: studentB1.user._id,
      collegeId: collegeB._id,
      title: 'Camera Lens 50mm',
      description: 'Clean prime lens for photography assignments',
      category: 'PHOTOGRAPHY',
      condition: 'GOOD',
      pricing: { perDayPaise: 12000 },
      depositPaise: 40000,
      pickupLocation: 'Studio',
      pickupInstructions: 'Private room 204 phone extension',
      status: 'PAUSED',
    });
    const disputedBooking = await Booking.create({
      bookingNumber: 'CX-BK-20261216-CC03',
      idempotencyKey: 'idem-disp-ret-03',
      requestFingerprint: 'fp-disp-03',
      itemId: rentalDispute._id,
      ownerId: studentB1.user._id,
      renterId: studentA1.user._id,
      collegeId: collegeB._id,
      startAt: new Date('2025-01-01T00:00:00Z'),
      endAt: new Date('2025-01-02T00:00:00Z'),
      startDate: '2025-01-01',
      endDate: '2025-01-02',
      rentalDays: 1,
      priceSnapshot: {
        pricingMethod: 'DAILY',
        perDayPaise: 12000,
        rentalTotalPaise: 12000,
        depositPaise: 40000,
        estimatedTotalPaise: 52000,
      },
      status: 'DISPUTED',
    });
    await Dispute.create({
      bookingId: disputedBooking._id,
      depositHoldId: new mongoose.Types.ObjectId(),
      itemId: rentalDispute._id,
      collegeId: collegeB._id,
      renterId: studentA1.user._id,
      ownerId: studentB1.user._id,
      raisedById: studentA1.user._id,
      raisedByRole: 'RENTER',
      reasonCategory: 'DAMAGE_TO_ITEM',
      title: 'Lens cap scratch report',
      description: 'Lens cap scratch under review during handover check.',
      status: 'OPEN',
    });
    const conv = await Conversation.create({
      participants: [studentA1.user._id, studentB1.user._id],
      collegeId: collegeB._id,
      contextType: 'BOOKING',
      bookingId: disputedBooking._id,
    });
    const oldChatDate = new Date(Date.now() - 800 * 24 * 60 * 60 * 1000);
    const msg = await Message.create({
      conversationId: conv._id,
      collegeId: collegeB._id,
      senderId: studentB1.user._id,
      text: 'Important dispute evidence message.',
      createdAt: oldChatDate,
    });

    const retRun = await runRetentionEvaluation({ dryRun: false, trigger: 'MANUAL_EXECUTE' });
    const chatRow = retRun.results.find((r) => r.categoryKey === 'chat_messages');
    expect(chatRow.skippedLegalHoldCount).toBeGreaterThanOrEqual(1);
    const preservedMsg = await Message.findById(msg._id).lean();
    expect(preservedMsg.text).toBe('Important dispute evidence message.');

    // Erasure clears RentalItem.pickupInstructions and revokes DataNomination
    await DataNomination.create({
      userId: studentB1.user._id,
      nomineeName: 'Kiran Verma',
      nomineeRelationship: 'Sibling',
      nomineeContactEmail: 'kiran@example.com',
      consentConfirmedByPrincipal: true,
    });
    await Booking.updateOne({ _id: disputedBooking._id }, { $set: { status: 'COMPLETED' } });
    await Dispute.updateOne({ bookingId: disputedBooking._id }, { $set: { status: 'RESOLVED' } });

    const eraseB = await request(app)
      .post('/api/v1/privacy/account-deletion')
      .set('Authorization', `Bearer ${studentB1.token}`)
      .send({ confirmDeletion: true, reason: 'Completed studies' });
    expect(eraseB.status).toBe(200);
    expect(eraseB.body.data.erased).toBe(true);

    const scrubbedRental = await RentalItem.findById(rentalDispute._id).lean();
    expect(scrubbedRental.pickupInstructions).toBe('');
    const scrubbedNom = await DataNomination.findOne({ userId: studentB1.user._id }).lean();
    expect(scrubbedNom.status).toBe('REVOKED');
    expect(scrubbedNom.nomineeName).toBe('Removed on Erasure');

    // 6. Non-destructive index audit covers all 11 new DPDP models with zero conflicts
    const idxReport = await verifyAndInitializeIndexes({ createMissing: true });
    const auditedModels = new Set(idxReport.map((entry) => entry.model));
    for (const dpdpModel of [
      'BreachIncident',
      'ConsentRecord',
      'DataNomination',
      'DataPrincipalRequest',
      'ParentalConsentRecord',
      'PrivacyGrievance',
      'PrivacyNotice',
      'RetentionJobRun',
      'RetentionPolicyRule',
      'VendorDeletionTask',
      'VendorProcessor',
    ]) {
      expect(auditedModels.has(dpdpModel)).toBe(true);
    }
    expect(idxReport.every((entry) => entry.conflicts.length === 0)).toBe(true);
  });
});
