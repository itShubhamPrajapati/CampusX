import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { repairAdminCollegeScope } from '../modules/colleges/adminCollegeAssociation.service.js';
import { seedConfiguredCollege } from '../modules/colleges/college.service.js';
import { hashPassword } from '../utils/crypto.js';

export async function seedDemoCollegeAndAdmin({
  collegeName = env.DEMO_COLLEGE_NAME,
  domains = env.DEMO_COLLEGE_DOMAIN_LIST,
  adminName: explicitAdminName = env.SEED_ADMIN_NAME,
  adminEmail: explicitAdminEmail = env.SEED_ADMIN_EMAIL,
  adminPassword: explicitAdminPassword = env.SEED_ADMIN_PASSWORD,
} = {}) {
  const collegeResult = await seedConfiguredCollege({ collegeName, domains });
  if (collegeResult.seeded) {
    console.info(
      `[SEED] College allowlist synced: ${collegeResult.college.name} (${collegeResult.college.emailDomains.join(', ')})`
    );
  } else {
    console.info(`[SEED] College seed skipped: ${collegeResult.reason}`);
  }

  const adminName = String(explicitAdminName || '').trim();
  const adminEmail = String(explicitAdminEmail || '').trim().toLowerCase();
  const adminPassword = String(explicitAdminPassword || '');

  if (!adminName || !adminEmail || !adminPassword) {
    console.warn(
      '[SEED] Skipping admin seed: set SEED_ADMIN_NAME, SEED_ADMIN_EMAIL, and SEED_ADMIN_PASSWORD in server/.env.'
    );
    return { college: collegeResult.college, admin: { seeded: false, reason: 'incomplete_env' } };
  }

  if (adminPassword.length < 10) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 10 characters long.');
  }

  if (!collegeResult.college?.id) {
    throw new Error(
      'Cannot seed or verify ADMIN account without an explicit ACTIVE college (set DEMO_COLLEGE_NAME and DEMO_COLLEGE_EMAIL_DOMAINS in server/.env).'
    );
  }

  const existing = await User.findOne({ email: adminEmail });
  if (existing) {
    const repairResult = await repairAdminCollegeScope({
      adminEmail,
      collegeName: collegeResult.college.name,
    });
    console.info(
      `[SEED] Existing account (${adminEmail}) checked [${repairResult.reason}]; college scope "${repairResult.collegeName}" verified; password preserved.`
    );
    return {
      college: collegeResult.college,
      admin: { seeded: false, repaired: repairResult.repaired, reason: repairResult.reason },
    };
  }

  const passwordHash = await hashPassword(adminPassword);
  await User.create({
    fullName: adminName,
    email: adminEmail,
    passwordHash,
    collegeId: collegeResult.college.id,
    role: 'ADMIN',
    emailVerifiedAt: new Date(),
    verificationStatus: 'VERIFIED',
    accountStatus: 'ACTIVE',
  });

  console.info(
    `[SEED] Created initial ADMIN account for ${adminEmail} scoped to "${collegeResult.college.name}".`
  );
  return { college: collegeResult.college, admin: { seeded: true, repaired: false } };
}

async function runSeed() {
  if (env.APP_ENV === 'production') {
    throw new Error('Demo seeding script (seed:demo) is strictly disabled when APP_ENV is production.');
  }

  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured in server/.env before running seed:demo.');
  }

  const dbResult = await connectDatabase();
  if (!dbResult.connected) {
    throw new Error(`Could not connect to MongoDB: ${dbResult.error || dbResult.reason}`);
  }

  await seedDemoCollegeAndAdmin();
}

const isDirectExecution =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isDirectExecution) {
  runSeed()
    .then(async () => {
      await disconnectDatabase();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('[SEED] Failed:', error.message);
      await disconnectDatabase();
      process.exit(1);
    });
}
