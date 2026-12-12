import { env } from '../../config/env.js';
import { College } from '../../models/College.js';
import { User } from '../../models/User.js';

/**
 * Resolves the explicitly configured active demo/institution College without ever
 * picking an arbitrary college if multiple colleges exist or configuration is missing.
 */
export async function resolveConfiguredTargetCollege(explicitCollegeName = null) {
  const targetName = String(explicitCollegeName ?? env.DEMO_COLLEGE_NAME ?? '').trim();

  if (!targetName) {
    const activeCount = await College.countDocuments({ status: 'ACTIVE' });
    if (activeCount > 1) {
      throw new Error(
        `Multiple (${activeCount}) ACTIVE colleges exist and DEMO_COLLEGE_NAME is not set. Configure DEMO_COLLEGE_NAME in server/.env to avoid assigning an arbitrary college.`
      );
    }
    throw new Error(
      'DEMO_COLLEGE_NAME must be explicitly configured in server/.env to associate an ADMIN account with a college.'
    );
  }

  const matches = await College.find({ name: targetName });
  if (matches.length === 0) {
    throw new Error(
      `Configured college "${targetName}" was not found in MongoDB. Run seed:demo or create the College first.`
    );
  }
  if (matches.length > 1) {
    throw new Error(
      `Multiple College records matched "${targetName}". Resolve duplicate college records manually before assigning admin scope.`
    );
  }

  const college = matches[0];
  if (college.status !== 'ACTIVE') {
    throw new Error(
      `Configured college "${college.name}" has status "${college.status}". Only ACTIVE colleges can be assigned to an ADMIN account.`
    );
  }

  return college;
}

/**
 * Safely assigns or repairs collegeId on an existing explicitly identified ADMIN account.
 * Never promotes STUDENT -> ADMIN and never modifies SUPER_ADMIN accounts.
 */
export async function repairAdminCollegeScope({ adminEmail, collegeName = null } = {}) {
  const normalizedEmail = String(adminEmail ?? env.SEED_ADMIN_EMAIL ?? '')
    .trim()
    .toLowerCase();

  if (!normalizedEmail) {
    throw new Error(
      'SEED_ADMIN_EMAIL is not configured in server/.env. Refusing to guess which ADMIN account to repair.'
    );
  }

  const targetCollege = await resolveConfiguredTargetCollege(collegeName);

  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new Error(`No account found for configured SEED_ADMIN_EMAIL (${normalizedEmail}).`);
  }

  if (user.role === 'SUPER_ADMIN') {
    throw new Error(
      `Account ${normalizedEmail} is SUPER_ADMIN (platform-wide). Refusing to confine or alter SUPER_ADMIN scope.`
    );
  }

  if (user.role !== 'ADMIN') {
    throw new Error(
      `Account ${normalizedEmail} has role ${user.role}. Refusing to promote or modify non-ADMIN accounts.`
    );
  }

  if (user.collegeId) {
    if (String(user.collegeId) === String(targetCollege._id)) {
      return {
        repaired: false,
        reason: 'already_assigned',
        adminId: String(user._id),
        collegeId: String(targetCollege._id),
        collegeName: targetCollege.name,
        role: user.role,
      };
    }

    const existingCollege = await College.findById(user.collegeId).select('name status').lean();
    if (existingCollege) {
      throw new Error(
        `ADMIN account ${normalizedEmail} is already assigned to another existing college (${existingCollege.name}). Resolve college assignment mismatch manually.`
      );
    }
  }

  // Update strictly collegeId using atomic update preserving existing role and credentials
  const updated = await User.findOneAndUpdate(
    { _id: user._id, role: 'ADMIN' },
    { $set: { collegeId: targetCollege._id } },
    { new: true }
  );

  return {
    repaired: true,
    reason: user.collegeId ? 'repaired_broken_reference' : 'assigned_missing_college',
    adminId: String(updated._id),
    collegeId: String(targetCollege._id),
    collegeName: targetCollege.name,
    role: updated.role,
  };
}
