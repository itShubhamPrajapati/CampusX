import crypto from 'node:crypto';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { migration as m0001 } from '../migrations/0001_verify_core_indexes_and_defaults.js';
import { SchemaMigration } from '../models/SchemaMigration.js';

export const REGISTERED_MIGRATIONS = [m0001];

function computeChecksum(migration) {
  return crypto
    .createHash('sha256')
    .update(`${migration.version}:${migration.name}:${migration.description || ''}`)
    .digest('hex');
}

/**
 * Runs registered forward migrations idempotently with optional dryRun preview.
 */
export async function runPendingMigrations({ dryRun = false } = {}) {
  const results = [];

  for (const migration of REGISTERED_MIGRATIONS) {
    const checksum = computeChecksum(migration);
    const existing = await SchemaMigration.findOne({ version: migration.version }).lean();

    if (existing) {
      if (existing.checksum !== checksum) {
        throw new Error(
          `Migration ${migration.version} (${migration.name}) checksum mismatch against applied history.`
        );
      }
      results.push({
        version: migration.version,
        name: migration.name,
        status: 'ALREADY_APPLIED',
        notes: existing.notes || '',
      });
      continue;
    }

    const outcome = await migration.up({ dryRun });
    if (!dryRun) {
      await SchemaMigration.create({
        version: migration.version,
        name: migration.name,
        checksum,
        notes: outcome?.notes || '',
      });
    }

    results.push({
      version: migration.version,
      name: migration.name,
      status: dryRun ? 'DRY_RUN_PENDING' : 'APPLIED',
      notes: outcome?.notes || '',
    });
  }

  return results;
}

if (process.argv[1] && process.argv[1].endsWith('runMigrations.js')) {
  (async () => {
    const dryRun = process.argv.includes('--dry-run');
    if (!env.MONGODB_URI) {
      throw new Error('MONGODB_URI is required to run database migrations.');
    }

    const dbRes = await connectDatabase();
    if (!dbRes.connected) {
      throw new Error(`Database connection failed: ${dbRes.error || dbRes.reason}`);
    }

    const summary = await runPendingMigrations({ dryRun });
    console.table(summary);
    await disconnectDatabase();
  })().catch(async (err) => {
    console.error('[MIGRATE] Migration failed:', err.message);
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  });
}
