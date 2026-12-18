import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Service, sanitizeService } from '../../models/Service.js';
import { ServiceOrder } from '../../models/ServiceOrder.js';
import {
  ServiceProviderProfile,
  sanitizeServiceProviderProfile,
} from '../../models/ServiceProviderProfile.js';
import { storageService } from '../../services/storage/storage.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { getEffectivePlatformSettings } from '../admin/platformSettings.service.js';
import { assertConsentNotWithdrawn } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';

const SAFE_PROVIDER_POPULATE = 'fullName department academicYear profileImage';

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generateServiceSlug(title) {
  const base = String(title || 'service')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'campus-service'}-${suffix}`;
}

function normalizeTags(tags = []) {
  const seen = new Set();
  const result = [];
  for (const tag of tags) {
    const clean = String(tag || '').trim();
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

async function findOwnedServiceOrFail(user, serviceId) {
  const service = await Service.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Service listing not found.', 'SERVICE_NOT_FOUND');
  }
  if (service.providerId.toString() !== user.id) {
    throw new ApiError(
      403,
      'You can only manage service listings that you created.',
      'SERVICE_OWNERSHIP_DENIED'
    );
  }
  return service;
}

export async function createServiceListing(user, payload) {
  const settings = await getEffectivePlatformSettings();
  if (!settings.servicesEnabled) {
    throw new ApiError(
      503,
      'Service listing creation is temporarily paused for platform maintenance.',
      'SERVICES_FEATURE_DISABLED'
    );
  }

  if (!user.collegeId) {
    throw new ApiError(
      403,
      'Your account must be associated with an active college to create services.',
      'COLLEGE_MEMBERSHIP_REQUIRED'
    );
  }

  await assertConsentNotWithdrawn(
    user.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transaction consent is currently withdrawn. Re-enable it in Privacy Center to create service listings.'
  );

  const service = await Service.create({
    providerId: user.id,
    collegeId: user.collegeId,
    title: payload.title,
    slug: generateServiceSlug(payload.title),
    description: payload.description,
    category: payload.category,
    tags: normalizeTags(payload.tags),
    pricing: {
      fixedPricePaise: payload.pricing.fixedPricePaise,
    },
    deliveryDays: payload.deliveryDays,
    revisionsAllowed: payload.revisionsAllowed ?? 1,
    requirementsPrompt: payload.requirementsPrompt || '',
    policyAccepted: Boolean(payload.policyAccepted),
    status: 'DRAFT',
  });

  await service.populate('providerId', SAFE_PROVIDER_POPULATE);
  return sanitizeService(service);
}

export async function listMarketplaceServices(user, query) {
  if (!user.collegeId) {
    throw new ApiError(
      403,
      'Verified campus membership is required to browse college services.',
      'COLLEGE_MEMBERSHIP_REQUIRED'
    );
  }

  const filter = {
    collegeId: user.collegeId,
    status: 'ACTIVE',
  };

  if (query.category) {
    filter.category = query.category;
  }

  if (query.search) {
    const regex = new RegExp(escapeRegExp(query.search), 'i');
    filter.$or = [{ title: regex }, { description: regex }, { tags: regex }];
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter['pricing.fixedPricePaise'] = {};
    if (query.minPrice !== undefined) filter['pricing.fixedPricePaise'].$gte = query.minPrice;
    if (query.maxPrice !== undefined) filter['pricing.fixedPricePaise'].$lte = query.maxPrice;
  }

  if (query.minDeliveryDays !== undefined || query.maxDeliveryDays !== undefined) {
    filter.deliveryDays = {};
    if (query.minDeliveryDays !== undefined) filter.deliveryDays.$gte = query.minDeliveryDays;
    if (query.maxDeliveryDays !== undefined) filter.deliveryDays.$lte = query.maxDeliveryDays;
  }

  const sortMap = {
    newest: { createdAt: -1 },
    price_asc: { 'pricing.fixedPricePaise': 1, createdAt: -1 },
    price_desc: { 'pricing.fixedPricePaise': -1, createdAt: -1 },
    delivery_fast: { deliveryDays: 1, createdAt: -1 },
  };
  const sortOrder = sortMap[query.sort] || sortMap.newest;
  const skip = (query.page - 1) * query.limit;

  const [services, total] = await Promise.all([
    Service.find(filter)
      .populate('providerId', SAFE_PROVIDER_POPULATE)
      .sort(sortOrder)
      .skip(skip)
      .limit(query.limit),
    Service.countDocuments(filter),
  ]);

  return {
    services: services.map((svc) => sanitizeService(svc)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getServiceById(user, serviceId) {
  const service = await Service.findById(serviceId).populate('providerId', SAFE_PROVIDER_POPULATE);
  if (!service) {
    throw new ApiError(404, 'Service listing not found.', 'SERVICE_NOT_FOUND');
  }

  const providerIdStr = service.providerId?._id
    ? service.providerId._id.toString()
    : service.providerId.toString();
  const isOwner = providerIdStr === user.id;

  if (!user.collegeId || service.collegeId.toString() !== user.collegeId.toString()) {
    throw new ApiError(
      403,
      'You can only view service listings within your own campus.',
      'COLLEGE_SCOPE_DENIED'
    );
  }

  if (!isOwner && service.status !== 'ACTIVE') {
    throw new ApiError(
      404,
      'This service listing is not currently active.',
      'SERVICE_NOT_AVAILABLE'
    );
  }

  const [profileDoc, relatedDocs] = await Promise.all([
    ServiceProviderProfile.findOne({ userId: providerIdStr }).populate(
      'userId',
      SAFE_PROVIDER_POPULATE
    ),
    Service.find({
      _id: { $ne: service._id },
      providerId: providerIdStr,
      collegeId: service.collegeId,
      status: 'ACTIVE',
    })
      .populate('providerId', SAFE_PROVIDER_POPULATE)
      .sort({ createdAt: -1 })
      .limit(4),
  ]);

  return {
    service: sanitizeService(service, {
      providerProfile: sanitizeServiceProviderProfile(profileDoc),
    }),
    otherServices: relatedDocs.map((doc) => sanitizeService(doc)),
  };
}

export async function listMyServices(user, query) {
  const filter = { providerId: user.id };
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [services, total] = await Promise.all([
    Service.find(filter)
      .populate('providerId', SAFE_PROVIDER_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    Service.countDocuments(filter),
  ]);

  const serviceIds = services.map((s) => s._id);
  const countMap = new Map();
  if (serviceIds.length > 0) {
    const counts = await ServiceOrder.aggregate([
      {
        $match: {
          serviceId: { $in: serviceIds.map((id) => new mongoose.Types.ObjectId(id)) },
          status: {
            $in: [
              'REQUESTED',
              'ACCEPTED',
              'PAYMENT_PENDING',
              'IN_PROGRESS',
              'SUBMITTED',
              'REVISION_REQUESTED',
            ],
          },
        },
      },
      {
        $group: {
          _id: '$serviceId',
          count: { $sum: 1 },
        },
      },
    ]);
    for (const row of counts) {
      countMap.set(row._id.toString(), row.count);
    }
  }

  return {
    services: services.map((svc) =>
      sanitizeService(svc, { incomingOrderCount: countMap.get(svc._id.toString()) ?? 0 })
    ),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function updateServiceListing(user, serviceId, payload) {
  const service = await findOwnedServiceOrFail(user, serviceId);

  if (service.status === 'ARCHIVED') {
    throw new ApiError(
      409,
      'Archived service listings cannot be edited.',
      'ARCHIVED_SERVICE_IMMUTABLE'
    );
  }

  if (payload.title !== undefined) service.title = payload.title;
  if (payload.description !== undefined) service.description = payload.description;
  if (payload.category !== undefined) service.category = payload.category;
  if (payload.tags !== undefined) service.tags = normalizeTags(payload.tags);
  if (payload.pricing?.fixedPricePaise !== undefined) {
    service.pricing.fixedPricePaise = payload.pricing.fixedPricePaise;
  }
  if (payload.deliveryDays !== undefined) service.deliveryDays = payload.deliveryDays;
  if (payload.revisionsAllowed !== undefined) service.revisionsAllowed = payload.revisionsAllowed;
  if (payload.requirementsPrompt !== undefined) {
    service.requirementsPrompt = payload.requirementsPrompt;
  }

  await service.save();
  await service.populate('providerId', SAFE_PROVIDER_POPULATE);
  return sanitizeService(service);
}

export async function uploadServiceImages(user, serviceId, files = []) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new ApiError(
      400,
      'Please select at least one JPEG, PNG, or WebP image to upload.',
      'SERVICE_IMAGES_REQUIRED'
    );
  }

  const service = await findOwnedServiceOrFail(user, serviceId);
  if (service.status === 'ARCHIVED') {
    throw new ApiError(
      409,
      'Images cannot be uploaded to an archived service listing.',
      'ARCHIVED_SERVICE_IMMUTABLE'
    );
  }

  if (service.galleryImages.length + files.length > 5) {
    throw new ApiError(
      400,
      `You can attach at most 5 images per service listing (${service.galleryImages.length} already uploaded).`,
      'SERVICE_IMAGE_LIMIT_EXCEEDED'
    );
  }

  const uploaded = await storageService.uploadMultipleImages(files, {
    altPrefix: service.title,
    folder: 'services',
  });

  try {
    service.galleryImages.push(...uploaded);
    if (!service.thumbnail?.url && service.galleryImages.length > 0) {
      const first = service.galleryImages[0];
      service.thumbnail = {
        url: first.url,
        publicId: first.publicId,
        storageProvider: first.storageProvider,
      };
    }
    await service.save();
    await service.populate('providerId', SAFE_PROVIDER_POPULATE);
    return sanitizeService(service);
  } catch (error) {
    await Promise.allSettled(uploaded.map((img) => storageService.deleteImage(img)));
    throw error;
  }
}

export async function removeServiceImage(user, serviceId, imageId) {
  const service = await findOwnedServiceOrFail(user, serviceId);
  if (service.status === 'ARCHIVED') {
    throw new ApiError(
      409,
      'Images cannot be deleted from an archived service listing.',
      'ARCHIVED_SERVICE_IMMUTABLE'
    );
  }

  const target = service.galleryImages.id(imageId);
  if (!target) {
    throw new ApiError(404, 'Service image not found.', 'SERVICE_IMAGE_NOT_FOUND');
  }

  const snapshot = {
    publicId: target.publicId,
    storageProvider: target.storageProvider,
  };

  target.deleteOne();

  if (service.galleryImages.length > 0) {
    const nextPrimary = service.galleryImages[0];
    service.thumbnail = {
      url: nextPrimary.url,
      publicId: nextPrimary.publicId,
      storageProvider: nextPrimary.storageProvider,
    };
  } else {
    service.thumbnail = { url: '', publicId: '', storageProvider: '' };
    if (service.status === 'ACTIVE') {
      service.status = 'PAUSED';
    }
  }

  await service.save();
  await storageService.deleteImage(snapshot).catch(() => {});

  await service.populate('providerId', SAFE_PROVIDER_POPULATE);
  return sanitizeService(service);
}

export async function publishServiceListing(user, serviceId) {
  const service = await findOwnedServiceOrFail(user, serviceId);

  if (service.status === 'ARCHIVED') {
    throw new ApiError(
      409,
      'Archived service listings cannot be published.',
      'ARCHIVED_SERVICE_IMMUTABLE'
    );
  }

  if (service.status !== 'DRAFT') {
    throw new ApiError(
      409,
      `Only DRAFT service listings can be published (current status: ${service.status}).`,
      'INVALID_SERVICE_STATE'
    );
  }

  if (!service.policyAccepted) {
    throw new ApiError(
      400,
      'Academic integrity policy must be accepted before publishing.',
      'POLICY_ACCEPTANCE_REQUIRED'
    );
  }

  const hasThumbnail = Boolean(service.thumbnail?.url || service.galleryImages?.length > 0);
  if (!hasThumbnail) {
    throw new ApiError(
      400,
      'Upload at least one service thumbnail/showcase image before publishing.',
      'SERVICE_THUMBNAIL_REQUIRED'
    );
  }

  if (!service.thumbnail?.url && service.galleryImages.length > 0) {
    const first = service.galleryImages[0];
    service.thumbnail = {
      url: first.url,
      publicId: first.publicId,
      storageProvider: first.storageProvider,
    };
  }

  service.status = 'ACTIVE';
  await service.save();
  await service.populate('providerId', SAFE_PROVIDER_POPULATE);
  return sanitizeService(service);
}

export async function changeServiceStatus(user, serviceId, nextStatus) {
  const service = await findOwnedServiceOrFail(user, serviceId);

  if (service.status === 'ARCHIVED') {
    throw new ApiError(
      409,
      'Archived services cannot be resumed or reactivated.',
      'ARCHIVED_SERVICE_IMMUTABLE'
    );
  }

  if (service.status === 'DRAFT') {
    throw new ApiError(
      409,
      'Draft services must be published via the publish endpoint.',
      'PUBLISH_REQUIRED'
    );
  }

  if (nextStatus === 'ACTIVE') {
    const hasThumbnail = Boolean(service.thumbnail?.url || service.galleryImages?.length > 0);
    if (!hasThumbnail) {
      throw new ApiError(
        400,
        'Upload at least one service image before resuming this service.',
        'SERVICE_THUMBNAIL_REQUIRED'
      );
    }
  }

  service.status = nextStatus;
  await service.save();
  await service.populate('providerId', SAFE_PROVIDER_POPULATE);
  return sanitizeService(service);
}

export async function archiveServiceListing(user, serviceId) {
  const service = await findOwnedServiceOrFail(user, serviceId);

  if (service.status === 'ARCHIVED') {
    throw new ApiError(409, 'This service is already archived.', 'SERVICE_ALREADY_ARCHIVED');
  }

  service.status = 'ARCHIVED';
  await service.save();
  await service.populate('providerId', SAFE_PROVIDER_POPULATE);
  return sanitizeService(service);
}
