import { Booking } from '../../models/Booking.js';
import { College } from '../../models/College.js';
import { RentalItem, sanitizeRentalItem } from '../../models/RentalItem.js';
import { storageService } from '../../services/storage/storage.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { getEffectivePlatformSettings } from '../admin/platformSettings.service.js';
import { buildBlockingHoldFilter } from '../bookings/availability.service.js';
import { assertConsentNotWithdrawn } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';
import { assertNoProhibitedContent } from '../marketplace/marketplace.service.js';

const SAFE_OWNER_SELECT = 'fullName profileImage department academicYear verificationStatus';

function escapeRegex(input) {
  return String(input).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getUserCollegeId(user) {
  return user?.collegeId ?? null;
}

async function ensureActiveCollegeIfAssigned(collegeId) {
  if (!collegeId) return null;
  const college = await College.findOne({ _id: collegeId, status: 'ACTIVE' }).select('_id name status');
  if (!college) {
    throw new ApiError(
      403,
      'Your registered college is currently inactive.',
      'INACTIVE_COLLEGE'
    );
  }
  return college;
}

async function findOwnedListingOrFail(user, listingId) {
  const item = await RentalItem.findById(listingId)
    .populate('ownerId', SAFE_OWNER_SELECT)
    .populate('collegeId', 'name storeName');

  if (!item) {
    throw new ApiError(404, 'Rental listing not found.', 'RENTAL_NOT_FOUND');
  }

  const ownerId = String(item.ownerId?._id || item.ownerId);
  if (ownerId !== String(user.id)) {
    throw new ApiError(
      403,
      'You do not have permission to modify another student’s listing.',
      'NOT_LISTING_OWNER'
    );
  }

  return item;
}

function buildPaginationMeta({ page, limit, total }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

export async function createDraftRental(user, payload) {
  await assertConsentNotWithdrawn(
    user.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transactions consent is withdrawn. Re-grant consent in Privacy Center to create new listings.'
  );
  const settings = await getEffectivePlatformSettings();
  if (!settings.rentalsEnabled) {
    throw new ApiError(
      503,
      'Rental listing creation is temporarily paused for platform maintenance.',
      'RENTALS_FEATURE_DISABLED'
    );
  }

  const collegeId = getUserCollegeId(user);
  await ensureActiveCollegeIfAssigned(collegeId);
  assertNoProhibitedContent(payload);

  const item = await RentalItem.create({
    title: payload.title,
    description: payload.description,
    category: payload.category,
    brand: payload.brand ?? '',
    condition: payload.condition,
    sellerType: 'STUDENT',
    listingType: 'RENT',
    moderationStatus: 'APPROVED',
    createdBy: user.id,
    pricing: {
      perDayPaise: payload.pricing.perDayPaise,
      perWeekPaise: payload.pricing.perWeekPaise ?? null,
    },
    depositPaise: payload.depositPaise,
    minRentalDays: payload.minRentalDays,
    maxRentalDays: payload.maxRentalDays,
    pickupLocation: payload.pickupLocation,
    pickupInstructions: payload.pickupInstructions ?? '',
    images: [],
    ownerId: user.id,
    collegeId,
    status: 'DRAFT',
  });

  await item.populate('ownerId', SAFE_OWNER_SELECT);
  await item.populate('collegeId', 'name');

  return sanitizeRentalItem(item);
}

export async function listCollegeRentals(user, query) {
  const collegeId = getUserCollegeId(user);
  if (!collegeId) {
    throw new ApiError(
      403,
      'Verified college assignment is required to browse rentals.',
      'COLLEGE_SCOPE_REQUIRED'
    );
  }
  const filter = {
    collegeId,
    status: 'ACTIVE',
    moderationStatus: 'APPROVED',
    listingType: { $in: ['RENT', 'SALE_AND_RENT'] },
  };

  if (query.sellerType) {
    filter.sellerType = query.sellerType;
  }

  if (query.category) {
    filter.category = query.category;
  }

  if (query.condition) {
    filter.condition = query.condition;
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter['pricing.perDayPaise'] = {};
    if (query.minPrice !== undefined) {
      filter['pricing.perDayPaise'].$gte = query.minPrice;
    }
    if (query.maxPrice !== undefined) {
      filter['pricing.perDayPaise'].$lte = query.maxPrice;
    }
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ title: regex }, { description: regex }, { brand: regex }];
  }

  const sortMap = {
    newest: { createdAt: -1 },
    price_asc: { 'pricing.perDayPaise': 1, createdAt: -1 },
    price_desc: { 'pricing.perDayPaise': -1, createdAt: -1 },
  };
  const sortOrder = sortMap[query.sort] || sortMap.newest;

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    RentalItem.find(filter)
      .populate('ownerId', SAFE_OWNER_SELECT)
      .populate('collegeId', 'name storeName')
      .sort(sortOrder)
      .skip(skip)
      .limit(query.limit),
    RentalItem.countDocuments(filter),
  ]);

  return {
    items: items.map(sanitizeRentalItem),
    meta: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

export async function listMyRentals(user, query) {
  const filter = { ownerId: user.id };
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    RentalItem.find(filter)
      .populate('ownerId', SAFE_OWNER_SELECT)
      .populate('collegeId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    RentalItem.countDocuments(filter),
  ]);

  return {
    items: items.map(sanitizeRentalItem),
    meta: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

export async function getRentalDetails(user, listingId) {
  const item = await RentalItem.findById(listingId)
    .populate('ownerId', SAFE_OWNER_SELECT)
    .populate('collegeId', 'name storeName');

  if (!item) {
    throw new ApiError(404, 'Rental listing not found.', 'RENTAL_NOT_FOUND');
  }

  const isOwner = String(item.ownerId?._id || item.ownerId) === String(user.id);
  const itemCollegeId = item.collegeId?._id
    ? String(item.collegeId._id)
    : item.collegeId
      ? String(item.collegeId)
      : '';
  const userCollegeId = user.collegeId ? String(user.collegeId) : '';

  if (!isOwner) {
    if (itemCollegeId !== userCollegeId) {
      throw new ApiError(
        403,
        'You cannot access rental listings outside your college.',
        'COLLEGE_ACCESS_DENIED'
      );
    }
    if (item.status !== 'ACTIVE') {
      throw new ApiError(
        404,
        'This rental listing is currently unavailable.',
        'RENTAL_UNAVAILABLE'
      );
    }
  }

  const relatedDocs = await RentalItem.find({
    _id: { $ne: item._id },
    collegeId: getUserCollegeId(user),
    status: 'ACTIVE',
    moderationStatus: 'APPROVED',
    listingType: { $in: ['RENT', 'SALE_AND_RENT'] },
  })
    .populate('ownerId', SAFE_OWNER_SELECT)
    .populate('collegeId', 'name storeName')
    .sort({ createdAt: -1 })
    .limit(8);

  // Prefer items in the same category first while keeping college isolation strict.
  const sortedRelated = [
    ...relatedDocs.filter((doc) => doc.category === item.category),
    ...relatedDocs.filter((doc) => doc.category !== item.category),
  ].slice(0, 4);

  return {
    item: sanitizeRentalItem(item),
    relatedItems: sortedRelated.map(sanitizeRentalItem),
  };
}

export async function updateRentalListing(user, listingId, updates) {
  const item = await findOwnedListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(
      400,
      'Archived listings cannot be modified.',
      'ARCHIVED_LISTING_IMMUTABLE'
    );
  }

  const nextMin = updates.minRentalDays ?? item.minRentalDays;
  const nextMax = updates.maxRentalDays ?? item.maxRentalDays;
  if (nextMax < nextMin) {
    throw new ApiError(
      422,
      'Maximum rental duration must be greater than or equal to minimum rental duration.',
      'VALIDATION_ERROR'
    );
  }

  if (updates.title !== undefined) item.title = updates.title;
  if (updates.description !== undefined) item.description = updates.description;
  if (updates.category !== undefined) item.category = updates.category;
  if (updates.brand !== undefined) item.brand = updates.brand;
  if (updates.condition !== undefined) item.condition = updates.condition;
  if (updates.pricing !== undefined) {
    item.pricing = {
      perDayPaise: updates.pricing.perDayPaise,
      perWeekPaise: updates.pricing.perWeekPaise ?? null,
    };
  }
  if (updates.depositPaise !== undefined) item.depositPaise = updates.depositPaise;
  if (updates.minRentalDays !== undefined) item.minRentalDays = updates.minRentalDays;
  if (updates.maxRentalDays !== undefined) item.maxRentalDays = updates.maxRentalDays;
  if (updates.pickupLocation !== undefined) item.pickupLocation = updates.pickupLocation;
  if (updates.pickupInstructions !== undefined) item.pickupInstructions = updates.pickupInstructions;

  await item.save();
  return sanitizeRentalItem(item);
}

export async function addRentalImages(user, listingId, files) {
  const item = await findOwnedListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(
      400,
      'Cannot upload images to an archived listing.',
      'ARCHIVED_LISTING_IMMUTABLE'
    );
  }

  if (!Array.isArray(files) || files.length === 0) {
    throw new ApiError(400, 'Please select at least one image to upload.', 'IMAGES_REQUIRED');
  }

  if (item.images.length + files.length > 5) {
    throw new ApiError(
      400,
      `A listing can have at most 5 images. Currently ${item.images.length} attached.`,
      'MAX_IMAGES_EXCEEDED'
    );
  }

  const uploadedImages = await storageService.uploadMultipleImages(files, {
    altPrefix: item.title,
  });

  try {
    item.images.push(...uploadedImages);
    await item.save();
  } catch (error) {
    await Promise.allSettled(uploadedImages.map((img) => storageService.deleteImage(img)));
    throw error;
  }

  return sanitizeRentalItem(item);
}

export async function deleteRentalImage(user, listingId, imageId) {
  const item = await findOwnedListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(
      400,
      'Cannot modify images on an archived listing.',
      'ARCHIVED_LISTING_IMMUTABLE'
    );
  }

  const targetIndex = item.images.findIndex((img) => String(img._id) === String(imageId));
  if (targetIndex === -1) {
    throw new ApiError(404, 'Listing image not found.', 'IMAGE_NOT_FOUND');
  }

  const [removedImage] = item.images.splice(targetIndex, 1);

  let autoPaused = false;
  if (item.status === 'ACTIVE' && item.images.length === 0) {
    item.status = 'PAUSED';
    autoPaused = true;
  }

  await item.save();

  try {
    await storageService.deleteImage(removedImage);
  } catch (storageError) {
    console.warn('[STORAGE] Cleanup warning after image removal:', storageError.message);
  }

  return {
    item: sanitizeRentalItem(item),
    autoPaused,
  };
}

export async function publishRentalListing(user, listingId) {
  const item = await findOwnedListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(400, 'Archived listings cannot be published.', 'ARCHIVED_LISTING_IMMUTABLE');
  }

  if (item.status === 'ACTIVE') {
    throw new ApiError(409, 'This listing is already published.', 'LISTING_ALREADY_ACTIVE');
  }

  if (item.status !== 'DRAFT') {
    throw new ApiError(
      409,
      'Only DRAFT listings can be published. Use the status endpoint to resume a paused listing.',
      'INVALID_PUBLISH_STATE'
    );
  }

  await ensureActiveCollegeIfAssigned(getUserCollegeId(user));

  if (!item.images || item.images.length < 1) {
    throw new ApiError(
      400,
      'Upload at least one product image before publishing this listing.',
      'IMAGES_REQUIRED_TO_PUBLISH'
    );
  }

  item.status = 'ACTIVE';
  await item.save();

  return sanitizeRentalItem(item);
}

export async function updateRentalStatus(user, listingId, nextStatus) {
  const item = await findOwnedListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(
      400,
      'Archived listings cannot be resumed or modified.',
      'ARCHIVED_LISTING_IMMUTABLE'
    );
  }

  if (item.status === 'DRAFT') {
    throw new ApiError(
      400,
      'Draft listings must be published using the publish endpoint.',
      'USE_PUBLISH_ENDPOINT'
    );
  }

  if (item.status === nextStatus) {
    return sanitizeRentalItem(item);
  }

  if (nextStatus === 'ACTIVE' && (!item.images || item.images.length < 1)) {
    throw new ApiError(
      400,
      'Upload at least one product image before resuming this listing.',
      'IMAGES_REQUIRED_TO_PUBLISH'
    );
  }

  item.status = nextStatus;
  await item.save();

  return sanitizeRentalItem(item);
}

export async function archiveRentalListing(user, listingId) {
  const item = await findOwnedListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(409, 'This listing is already archived.', 'LISTING_ALREADY_ARCHIVED');
  }

  const activeHold = await Booking.exists({
    itemId: item._id,
    ...buildBlockingHoldFilter(new Date()),
  });

  if (activeHold) {
    throw new ApiError(
      409,
      'Cannot archive this listing while active or pending booking holds exist.',
      'ACTIVE_BOOKING_HOLD_EXISTS'
    );
  }

  item.status = 'ARCHIVED';
  await item.save();

  return sanitizeRentalItem(item);
}
