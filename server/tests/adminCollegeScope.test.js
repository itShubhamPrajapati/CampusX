import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { College } from '../src/models/College.js';
import { User } from '../src/models/User.js';
import { resolveAdminCollegeScope } from '../src/modules/admin/adminScope.js';
import { repairAdminCollegeScope } from '../src/modules/colleges/adminCollegeAssociation.service.js';
import { seedDemoCollegeAndAdmin } from '../src/scripts/seedDemo.js';
import { hashPassword, signAccessToken } from '../src/utils/crypto.js';

let replSet;

async function createAccount({
  fullName,
  email,
  collegeId = null,
  studentId = undefined,
  role = 'STUDENT',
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
    verificationStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
  });
  return { user, token: signAccessToken(user) };
}

describe('Admin College Scope Bug Fix, Seed Idempotency & Repair Suite', () => {
  let collegeA;
  let collegeB;
  let inactiveCollege;
  let validAdminA;
  let unscopedAdmin;
  let deletedCollegeAdmin;
  let inactiveCollegeAdmin;
  let superAdmin;
  let studentA;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  beforeEach(async () => {
    await Promise.all([College.deleteMany({}), User.deleteMany({})]);

    collegeA = await College.create({
      name: 'CampusX Alpha Tech',
      emailDomains: ['alpha.ac.in'],
      status: 'ACTIVE',
    });

    collegeB = await College.create({
      name: 'CampusX Beta Arts',
      emailDomains: ['beta.ac.in'],
      status: 'ACTIVE',
    });

    inactiveCollege = await College.create({
      name: 'CampusX Suspended Campus',
      emailDomains: ['inactive.ac.in'],
      status: 'INACTIVE',
    });

    validAdminA = await createAccount({
      fullName: 'Valid Alpha Admin',
      email: 'admin@alpha.ac.in',
      collegeId: collegeA._id,
      role: 'ADMIN',
    });

    unscopedAdmin = await createAccount({
      fullName: 'Missing Scope Admin',
      email: 'noscope@alpha.ac.in',
      collegeId: null,
      role: 'ADMIN',
    });

    deletedCollegeAdmin = await createAccount({
      fullName: 'Broken Ref Admin',
      email: 'brokenref@alpha.ac.in',
      collegeId: new mongoose.Types.ObjectId(),
      role: 'ADMIN',
    });

    inactiveCollegeAdmin = await createAccount({
      fullName: 'Inactive College Admin',
      email: 'inactive@inactive.ac.in',
      collegeId: inactiveCollege._id,
      role: 'ADMIN',
    });

    superAdmin = await createAccount({
      fullName: 'Global Super Admin',
      email: 'root@campusx.internal',
      collegeId: null,
      role: 'SUPER_ADMIN',
    });

    studentA = await createAccount({
      fullName: 'Verified Student',
      email: 'stu@alpha.ac.in',
      collegeId: collegeA._id,
      studentId: 'ALP-101',
      role: 'STUDENT',
    });
  });

  it('1) allows ADMIN with valid ACTIVE collegeId to access all admin endpoints within college scope', async () => {
    const endpoints = [
      '/api/v1/admin/colleges',
      '/api/v1/admin/verifications',
      '/api/v1/admin/analytics/overview',
      '/api/v1/admin/analytics/users',
      '/api/v1/admin/analytics/rentals',
      '/api/v1/admin/analytics/services',
      '/api/v1/admin/analytics/bookings',
      '/api/v1/admin/analytics/service-orders',
      '/api/v1/admin/analytics/disputes',
      '/api/v1/admin/analytics/reviews',
      '/api/v1/admin/users',
      '/api/v1/admin/rentals',
      '/api/v1/admin/services',
      '/api/v1/admin/transactions',
      '/api/v1/admin/disputes',
      '/api/v1/admin/reports',
      '/api/v1/admin/audit-logs',
      '/api/v1/admin/settings',
    ];

    for (const path of endpoints) {
      const res = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${validAdminA.token}`);
      expect(res.status, `Expected 200 on ${path}`).toBe(200);
    }
  });

  it('2 & 3) rejects ADMIN with missing, broken/non-existent, malformed, or INACTIVE collegeId', async () => {
    const protectedAdminGets = [
      '/api/v1/admin/analytics/overview',
      '/api/v1/admin/verifications',
      '/api/v1/admin/users',
      '/api/v1/admin/rentals',
      '/api/v1/admin/services',
      '/api/v1/admin/transactions',
      '/api/v1/admin/disputes',
      '/api/v1/admin/reports',
      '/api/v1/admin/audit-logs',
      '/api/v1/admin/settings',
      '/api/v1/admin/colleges',
    ];

    // Missing collegeId (null)
    for (const path of protectedAdminGets) {
      const res = await request(app)
        .get(path)
        .set('Authorization', `Bearer ${unscopedAdmin.token}`);
      expect(res.status, `Expected 403 for unscoped ADMIN on ${path}`).toBe(403);
      expect(res.body.code).toBe('ADMIN_COLLEGE_SCOPE_REQUIRED');
    }

    // Broken reference (non-existent College ObjectId -> populate returns null)
    const brokenRes = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${deletedCollegeAdmin.token}`);
    expect(brokenRes.status).toBe(403);
    expect(brokenRes.body.code).toBe('ADMIN_COLLEGE_SCOPE_REQUIRED');

    // Inactive College reference
    const inactiveRes = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${inactiveCollegeAdmin.token}`);
    expect(inactiveRes.status).toBe(403);
    expect(inactiveRes.body.code).toBe('ADMIN_COLLEGE_INACTIVE');

    // Unit-level invalid non-ObjectId collegeId string rejected
    expect(() =>
      resolveAdminCollegeScope({ role: 'ADMIN', collegeId: 'invalid-object-id' })
    ).toThrow(/missing an assigned college scope/i);
  });

  it('4, 5 & 6) blocks cross-college ADMIN access & STUDENT access, while preserving SUPER_ADMIN global access', async () => {
    // Cross-college ADMIN query rejected with 403
    const crossCollegeRes = await request(app)
      .get(`/api/v1/admin/analytics/overview?collegeId=${collegeB._id}`)
      .set('Authorization', `Bearer ${validAdminA.token}`);
    expect(crossCollegeRes.status).toBe(403);
    expect(crossCollegeRes.body.code).toBe('CROSS_COLLEGE_ADMIN_FORBIDDEN');

    const crossUsersRes = await request(app)
      .get(`/api/v1/admin/users?collegeId=${collegeB._id}`)
      .set('Authorization', `Bearer ${validAdminA.token}`);
    expect(crossUsersRes.status).toBe(403);
    expect(crossUsersRes.body.code).toBe('CROSS_COLLEGE_ADMIN_FORBIDDEN');

    // Student rejected from Admin APIs
    const studentTry = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${studentA.token}`);
    expect(studentTry.status).toBe(403);

    // SUPER_ADMIN retains platform-wide global access and cross-college visibility
    const superOverview = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(superOverview.status).toBe(200);
    expect(superOverview.body.data.scope.isGlobal).toBe(true);

    const superColleges = await request(app)
      .get('/api/v1/admin/colleges')
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(superColleges.status).toBe(200);
    expect(superColleges.body.data.colleges).toHaveLength(2);
  });

  it('7) seedDemoCollegeAndAdmin associates ADMIN collegeId cleanly and is strictly idempotent on re-runs', async () => {
    await Promise.all([College.deleteMany({}), User.deleteMany({})]);

    const seedConfig = {
      collegeName: 'CampusX Seed University',
      domains: ['seeduniv.ac.in'],
      adminName: 'Seed Admin',
      adminEmail: 'seedadmin@seeduniv.ac.in',
      adminPassword: 'StrongSeedPassword123',
    };

    const firstRun = await seedDemoCollegeAndAdmin(seedConfig);
    expect(firstRun.college.name).toBe('CampusX Seed University');
    expect(firstRun.admin.seeded).toBe(true);

    const secondRun = await seedDemoCollegeAndAdmin(seedConfig);
    expect(secondRun.admin.seeded).toBe(false);
    expect(secondRun.admin.reason).toBe('already_assigned');

    expect(await College.countDocuments({ name: 'CampusX Seed University' })).toBe(1);
    const admins = await User.find({ email: 'seedadmin@seeduniv.ac.in' }).lean();
    expect(admins).toHaveLength(1);
    expect(admins[0].role).toBe('ADMIN');
    expect(String(admins[0].collegeId)).toBe(firstRun.college.id);
  });

  it('8) repairAdminCollegeScope updates only the intended ADMIN, preserves role, and rejects ambiguity/role escalation', async () => {
    const repairResult = await repairAdminCollegeScope({
      adminEmail: 'noscope@alpha.ac.in',
      collegeName: 'CampusX Alpha Tech',
    });

    expect(repairResult.repaired).toBe(true);
    expect(repairResult.reason).toBe('assigned_missing_college');
    expect(repairResult.collegeId).toBe(String(collegeA._id));
    expect(repairResult.role).toBe('ADMIN');

    // Verified ADMIN can now access dashboard analytics cleanly
    const afterRepairRes = await request(app)
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${unscopedAdmin.token}`);
    expect(afterRepairRes.status).toBe(200);

    // Other unscoped account was NOT touched
    const untouchedBroken = await User.findById(deletedCollegeAdmin.user._id).lean();
    expect(String(untouchedBroken.collegeId)).toBe(String(deletedCollegeAdmin.user.collegeId));

    // Re-running repair is idempotent
    const secondRepair = await repairAdminCollegeScope({
      adminEmail: 'noscope@alpha.ac.in',
      collegeName: 'CampusX Alpha Tech',
    });
    expect(secondRepair.repaired).toBe(false);
    expect(secondRepair.reason).toBe('already_assigned');

    // Never promotes STUDENT -> ADMIN
    await expect(
      repairAdminCollegeScope({
        adminEmail: 'stu@alpha.ac.in',
        collegeName: 'CampusX Alpha Tech',
      })
    ).rejects.toThrow(/Refusing to promote/i);

    // Never confines or alters SUPER_ADMIN
    await expect(
      repairAdminCollegeScope({
        adminEmail: 'root@campusx.internal',
        collegeName: 'CampusX Alpha Tech',
      })
    ).rejects.toThrow(/SUPER_ADMIN/i);

    // Refuses to assign an arbitrary college when multiple ACTIVE colleges exist and DEMO_COLLEGE_NAME is unset
    await expect(
      repairAdminCollegeScope({
        adminEmail: 'noscope@alpha.ac.in',
        collegeName: '',
      })
    ).rejects.toThrow(/Multiple \(2\) ACTIVE colleges exist/i);
  });
});
