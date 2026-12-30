import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';

// Load all application models safely so schemas and index specs are registered
import '../models/AuditLog.js';
import '../models/Booking.js';
import '../models/BreachIncident.js';
import '../models/College.js';
import '../models/ConsentRecord.js';
import '../models/Conversation.js';
import '../models/DataNomination.js';
import '../models/DataPrincipalRequest.js';
import '../models/DepositHold.js';
import '../models/DepositLedgerEntry.js';
import '../models/Dispute.js';
import '../models/EmailOTP.js';
import '../models/HandoverToken.js';
import '../models/Message.js';
import '../models/Notification.js';
import '../models/ParentalConsentRecord.js';
import '../models/PasswordResetToken.js';
import '../models/Payment.js';
import '../models/PlatformSetting.js';
import '../models/PrivacyGrievance.js';
import '../models/PrivacyNotice.js';
import '../models/PurchaseOrder.js';
import '../models/RazorpayWebhookEvent.js';
import '../models/RefreshSession.js';
import '../models/Refund.js';
import '../models/RentalItem.js';
import '../models/Report.js';
import '../models/RetentionJobRun.js';
import '../models/RetentionPolicyRule.js';
import '../models/Review.js';
import '../models/SavedItem.js';
import '../models/Service.js';
import '../models/ServiceOrder.js';
import '../models/ServiceProviderProfile.js';
import '../models/User.js';
import '../models/VendorDeletionTask.js';
import '../models/VendorProcessor.js';
import mongoose from 'mongoose';

function normalizeKey(keyObj) {
  return JSON.stringify(keyObj || {});
}

/**
 * Non-destructive MongoDB index audit and creation script.
 * Never calls syncIndexes() or drops existing indexes/data.
 */
export async function verifyAndInitializeIndexes({ createMissing = true } = {}) {
  const report = [];
  const modelNames = mongoose.modelNames().sort();

  for (const modelName of modelNames) {
    const model = mongoose.model(modelName);
    const schemaIndexes = model.schema.indexes();
    const collectionExists = (
      await mongoose.connection.db.listCollections({ name: model.collection.name }).toArray()
    ).length > 0;

    let existingIndexes = [];
    if (collectionExists) {
      existingIndexes = await model.collection.indexes();
    }

    const existingByKey = new Map(existingIndexes.map((idx) => [normalizeKey(idx.key), idx]));
    const missing = [];
    const conflicts = [];

    for (const [keySpec, options] of schemaIndexes) {
      const existing = existingByKey.get(normalizeKey(keySpec));
      if (!existing) {
        missing.push({ keySpec, options });
      } else if (Boolean(existing.unique) !== Boolean(options?.unique)) {
        conflicts.push({
          keySpec,
          reason: `Unique mismatch (db=${Boolean(existing.unique)}, schema=${Boolean(options?.unique)})`,
        });
      }
    }

    let created = 0;
    if (createMissing && missing.length > 0 && conflicts.length === 0) {
      await model.createIndexes();
      created = missing.length;
    }

    report.push({
      model: modelName,
      collection: model.collection.name,
      existingCount: existingIndexes.length,
      missingCount: missing.length,
      createdCount: created,
      conflicts,
    });
  }

  return report;
}

if (process.argv[1] && process.argv[1].endsWith('initIndexes.js')) {
  (async () => {
    if (!env.MONGODB_URI) {
      throw new Error('MONGODB_URI is required to inspect or initialize database indexes.');
    }
    const dbRes = await connectDatabase();
    if (!dbRes.connected) {
      throw new Error(`Database connection failed: ${dbRes.error || dbRes.reason}`);
    }

    const report = await verifyAndInitializeIndexes({ createMissing: true });
    console.table(
      report.map((r) => ({
        model: r.model,
        collection: r.collection,
        existing: r.existingCount,
        missing: r.missingCount,
        created: r.createdCount,
        conflicts: r.conflicts.length,
      }))
    );

    const hasConflicts = report.some((r) => r.conflicts.length > 0);
    await disconnectDatabase();
    if (hasConflicts) {
      console.error('[INDEXES] Conflicts detected. Inspect existing collection indexes manually before resolving.');
      process.exit(1);
    }
  })().catch(async (err) => {
    console.error('[INDEXES] Initialization failed:', err.message);
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  });
}
