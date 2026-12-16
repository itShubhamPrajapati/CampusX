import { PrivacyNotice } from '../../models/PrivacyNotice.js';
import { RetentionPolicyRule } from '../../models/RetentionPolicyRule.js';
import { VendorProcessor } from '../../models/VendorProcessor.js';
import {
  buildDefaultPrivacyNoticeSeed,
  buildDefaultRetentionPolicies,
  buildDefaultVendors,
} from './privacy.config.js';

/**
 * Idempotently seeds baseline DPDP notice v1.0.0, retention policies, and vendor register
 * without overwriting admin customizations or existing database records.
 */
export async function ensureDefaultPrivacySeed() {
  const existingNotice = await PrivacyNotice.findOne({ isCurrent: true }).lean();
  if (!existingNotice) {
    const anyNotice = await PrivacyNotice.findOne().sort({ effectiveFrom: -1, createdAt: -1 }).lean();
    if (!anyNotice) {
      const seed = buildDefaultPrivacyNoticeSeed();
      await PrivacyNotice.create(seed);
    } else {
      await PrivacyNotice.updateOne({ _id: anyNotice._id }, { $set: { isCurrent: true } });
    }
  }

  const defaultPolicies = buildDefaultRetentionPolicies();
  for (const policy of defaultPolicies) {
    await RetentionPolicyRule.updateOne(
      { categoryKey: policy.categoryKey },
      { $setOnInsert: policy },
      { upsert: true }
    );
  }

  const defaultVendors = buildDefaultVendors();
  for (const vendor of defaultVendors) {
    await VendorProcessor.updateOne(
      { vendorKey: vendor.vendorKey },
      { $setOnInsert: vendor },
      { upsert: true }
    );
  }
}
