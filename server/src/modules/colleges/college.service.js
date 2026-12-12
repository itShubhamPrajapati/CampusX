import { env } from '../../config/env.js';
import { College } from '../../models/College.js';

export function extractEmailDomain(email) {
  const parts = String(email || '')
    .trim()
    .toLowerCase()
    .split('@');
  if (parts.length !== 2 || !parts[1]) {
    return '';
  }
  return parts[1];
}

export function isManualCollegeVerificationEnabled() {
  if (process.env.ALLOW_MANUAL_COLLEGE_VERIFICATION !== undefined) {
    return process.env.ALLOW_MANUAL_COLLEGE_VERIFICATION === 'true';
  }
  return env.ALLOW_MANUAL_COLLEGE_VERIFICATION;
}

export async function findActiveCollegeByEmail(email) {
  const domain = extractEmailDomain(email);
  if (!domain) return null;

  return College.findOne({
    status: 'ACTIVE',
    emailDomains: domain,
  });
}

export async function listPublicColleges({ search = '' } = {}) {
  const filter = { status: 'ACTIVE' };
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { emailDomains: { $regex: escaped, $options: 'i' } },
    ];
  }

  const colleges = await College.find(filter)
    .select('name emailDomains status createdAt')
    .sort({ name: 1 })
    .lean();

  return colleges.map((college) => ({
    id: String(college._id),
    name: college.name,
    emailDomains: college.emailDomains,
    status: college.status,
  }));
}

/**
 * Idempotently seeds or updates the configured college from environment variables.
 * Never invents college domains when DEMO_COLLEGE_NAME / DEMO_COLLEGE_EMAIL_DOMAINS are unset.
 */
export async function seedConfiguredCollege({
  collegeName: explicitName = null,
  domains: explicitDomains = null,
} = {}) {
  const collegeName = String(explicitName ?? env.DEMO_COLLEGE_NAME ?? '').trim();
  const domains = Array.isArray(explicitDomains)
    ? explicitDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
    : env.DEMO_COLLEGE_DOMAIN_LIST;

  if (!collegeName || domains.length === 0) {
    return {
      seeded: false,
      reason: 'DEMO_COLLEGE_NAME or DEMO_COLLEGE_EMAIL_DOMAINS is not configured.',
      college: null,
    };
  }

  const college = await College.findOneAndUpdate(
    { name: collegeName },
    {
      $set: {
        name: collegeName,
        status: 'ACTIVE',
      },
      $addToSet: {
        emailDomains: { $each: domains },
      },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
    }
  );

  return {
    seeded: true,
    college: {
      id: String(college._id),
      name: college.name,
      emailDomains: college.emailDomains,
      status: college.status,
    },
  };
}
