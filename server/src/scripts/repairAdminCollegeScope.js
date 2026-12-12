import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { repairAdminCollegeScope } from '../modules/colleges/adminCollegeAssociation.service.js';

async function runRepair() {
  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured in server/.env before running repair:admin-college-scope.');
  }

  const dbResult = await connectDatabase();
  if (!dbResult.connected) {
    throw new Error(`Could not connect to MongoDB: ${dbResult.error || dbResult.reason}`);
  }

  const result = await repairAdminCollegeScope({
    adminEmail: env.SEED_ADMIN_EMAIL,
    collegeName: env.DEMO_COLLEGE_NAME,
  });

  if (result.repaired) {
    console.info(
      `[REPAIR] Updated ADMIN (${result.adminId}) college scope -> "${result.collegeName}" (${result.collegeId}) [${result.reason}]. Role preserved: ${result.role}.`
    );
  } else {
    console.info(
      `[REPAIR] ADMIN (${result.adminId}) already associated with "${result.collegeName}" (${result.collegeId}). No changes needed.`
    );
  }
}

runRepair()
  .then(async () => {
    await disconnectDatabase();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('[REPAIR] Failed:', error.message);
    await disconnectDatabase();
    process.exit(1);
  });
