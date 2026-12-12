import { College } from '../models/College.js';
import { verifyAndInitializeIndexes } from '../scripts/initIndexes.js';

export const migration = {
  version: '0001',
  name: 'verify_core_indexes_and_defaults',
  description:
    'Safely backfills missing College.timezone defaults to Asia/Kolkata and verifies non-destructive model indexes.',
  async up({ dryRun = false } = {}) {
    const missingTimezoneCount = await College.countDocuments({
      $or: [{ timezone: { $exists: false } }, { timezone: null }, { timezone: '' }],
    });

    let updatedColleges = 0;
    if (!dryRun && missingTimezoneCount > 0) {
      const res = await College.updateMany(
        { $or: [{ timezone: { $exists: false } }, { timezone: null }, { timezone: '' }] },
        { $set: { timezone: 'Asia/Kolkata' } }
      );
      updatedColleges = res.modifiedCount || 0;
    }

    const indexReport = await verifyAndInitializeIndexes({ createMissing: !dryRun });
    const conflicts = indexReport.filter((item) => item.conflicts.length > 0);
    if (conflicts.length > 0) {
      throw new Error(
        `Index conflicts found on models: ${conflicts.map((item) => item.model).join(', ')}`
      );
    }

    return {
      notes: `collegesMissingTimezone=${missingTimezoneCount}, updatedColleges=${updatedColleges}, modelsChecked=${indexReport.length}`,
      missingTimezoneCount,
      updatedColleges,
      modelsChecked: indexReport.length,
    };
  },
};
