import { Service, sanitizeService } from '../../models/Service.js';
import {
  ServiceProviderProfile,
  sanitizeServiceProviderProfile,
} from '../../models/ServiceProviderProfile.js';
import { storageService } from '../../services/storage/storage.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { assertConsentNotWithdrawn, getConsentState } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';

const SAFE_USER_POPULATE = 'fullName department academicYear profileImage';

function normalizeSkills(skills = []) {
  const seen = new Set();
  const result = [];
  for (const raw of skills) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
    if (result.length >= 10) break;
  }
  return result;
}

export async function getMyServiceProfile(user) {
  const profile = await ServiceProviderProfile.findOne({ userId: user.id }).populate(
    'userId',
    SAFE_USER_POPULATE
  );
  return sanitizeServiceProviderProfile(profile);
}

export async function createMyServiceProfile(user, payload) {
  await assertConsentNotWithdrawn(
    user.id,
    DPDP_PURPOSE_KEYS.PUBLIC_REPUTATION_PROFILE,
    'Public skills showcase consent is currently withdrawn. Re-enable it in Privacy Center to publish a provider profile.'
  );
  if (!user.collegeId) {
    throw new ApiError(
      403,
      'Your account must be linked to an active college before creating a service profile.',
      'COLLEGE_MEMBERSHIP_REQUIRED'
    );
  }

  const existing = await ServiceProviderProfile.findOne({ userId: user.id }).select('_id');
  if (existing) {
    throw new ApiError(
      409,
      'You already have a service provider profile. Use profile update instead.',
      'PROVIDER_PROFILE_ALREADY_EXISTS'
    );
  }

  const profile = await ServiceProviderProfile.create({
    userId: user.id,
    collegeId: user.collegeId,
    headline: payload.headline,
    bio: payload.bio || '',
    skills: normalizeSkills(payload.skills),
    isAvailable: payload.isAvailable !== undefined ? Boolean(payload.isAvailable) : true,
  });

  await profile.populate('userId', SAFE_USER_POPULATE);
  return sanitizeServiceProviderProfile(profile);
}

export async function updateMyServiceProfile(user, payload) {
  await assertConsentNotWithdrawn(
    user.id,
    DPDP_PURPOSE_KEYS.PUBLIC_REPUTATION_PROFILE,
    'Public skills showcase consent is currently withdrawn. Re-enable it in Privacy Center to update your showcase profile.'
  );
  const profile = await ServiceProviderProfile.findOne({ userId: user.id });
  if (!profile) {
    throw new ApiError(
      404,
      'Service provider profile not found. Please create one first.',
      'PROVIDER_PROFILE_NOT_FOUND'
    );
  }

  if (payload.headline !== undefined) profile.headline = payload.headline;
  if (payload.bio !== undefined) profile.bio = payload.bio;
  if (payload.skills !== undefined) profile.skills = normalizeSkills(payload.skills);
  if (payload.isAvailable !== undefined) profile.isAvailable = Boolean(payload.isAvailable);

  await profile.save();
  await profile.populate('userId', SAFE_USER_POPULATE);
  return sanitizeServiceProviderProfile(profile);
}

export async function addPortfolioItem(user, payload, file) {
  await assertConsentNotWithdrawn(
    user.id,
    DPDP_PURPOSE_KEYS.PUBLIC_REPUTATION_PROFILE,
    'Public skills showcase consent is currently withdrawn. Re-enable it in Privacy Center to add portfolio items.'
  );

  if (!file) {
    throw new ApiError(
      400,
      'Please upload an image for the portfolio entry (JPEG, PNG, or WebP).',
      'PORTFOLIO_IMAGE_REQUIRED'
    );
  }

  const profile = await ServiceProviderProfile.findOne({ userId: user.id });
  if (!profile) {
    throw new ApiError(
      404,
      'Create your service provider profile before adding portfolio items.',
      'PROVIDER_PROFILE_NOT_FOUND'
    );
  }

  if (profile.portfolio.length >= 8) {
    throw new ApiError(
      400,
      'You can showcase at most 8 portfolio items on your profile.',
      'PORTFOLIO_LIMIT_REACHED'
    );
  }

  const uploaded = await storageService.uploadImage(file, {
    alt: payload.title,
    folder: 'portfolios',
  });

  try {
    profile.portfolio.push({
      title: payload.title,
      description: payload.description || '',
      imageUrl: uploaded.url,
      publicId: uploaded.publicId,
      storageProvider: uploaded.storageProvider,
      createdAt: new Date(),
    });
    await profile.save();
    await profile.populate('userId', SAFE_USER_POPULATE);
    return sanitizeServiceProviderProfile(profile);
  } catch (error) {
    await storageService.deleteImage(uploaded).catch(() => {});
    throw error;
  }
}

export async function removePortfolioItem(user, itemId) {
  const profile = await ServiceProviderProfile.findOne({ userId: user.id });
  if (!profile) {
    throw new ApiError(404, 'Service provider profile not found.', 'PROVIDER_PROFILE_NOT_FOUND');
  }

  const target = profile.portfolio.id(itemId);
  if (!target) {
    throw new ApiError(404, 'Portfolio item not found.', 'PORTFOLIO_ITEM_NOT_FOUND');
  }

  const snapshot = {
    publicId: target.publicId,
    storageProvider: target.storageProvider,
  };

  target.deleteOne();
  await profile.save();
  await storageService.deleteImage(snapshot).catch(() => {});

  await profile.populate('userId', SAFE_USER_POPULATE);
  return sanitizeServiceProviderProfile(profile);
}

export async function getPublicProviderProfile(viewerUser, targetUserId) {
  const profile = await ServiceProviderProfile.findOne({ userId: targetUserId }).populate(
    'userId',
    SAFE_USER_POPULATE
  );

  if (!profile) {
    throw new ApiError(404, 'Service provider profile not found.', 'PROVIDER_PROFILE_NOT_FOUND');
  }

  const showcaseConsent = await getConsentState(
    targetUserId,
    DPDP_PURPOSE_KEYS.PUBLIC_REPUTATION_PROFILE
  );
  if (showcaseConsent.recorded && !showcaseConsent.allowed) {
    throw new ApiError(
      404,
      'This student has hidden their public skills showcase profile in Privacy Preferences.',
      'PROVIDER_PROFILE_HIDDEN_BY_PRIVACY'
    );
  }

  if (
    !viewerUser.collegeId ||
    profile.collegeId.toString() !== viewerUser.collegeId.toString()
  ) {
    throw new ApiError(
      403,
      'You can only view service provider profiles from your own college.',
      'COLLEGE_SCOPE_DENIED'
    );
  }

  const activeServices = await Service.find({
    providerId: targetUserId,
    collegeId: profile.collegeId,
    status: 'ACTIVE',
  })
    .populate('providerId', SAFE_USER_POPULATE)
    .sort({ createdAt: -1 })
    .limit(12);

  return {
    profile: sanitizeServiceProviderProfile(profile),
    services: activeServices.map((svc) => sanitizeService(svc)),
  };
}
