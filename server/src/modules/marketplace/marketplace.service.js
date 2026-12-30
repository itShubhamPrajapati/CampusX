import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Booking } from '../../models/Booking.js';
import { College } from '../../models/College.js';
import { PurchaseOrder } from '../../models/PurchaseOrder.js';
import {
  MARKETPLACE_CATEGORIES,
  RentalItem,
  sanitizeRentalItem,
} from '../../models/RentalItem.js';
import { storageService } from '../../services/storage/storage.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { getEffectivePlatformSettings } from '../admin/platformSettings.service.js';
import { assertConsentNotWithdrawn } from '../privacy/consent.service.js';
import { DPDP_PURPOSE_KEYS } from '../privacy/privacy.config.js';
import { findProhibitedItemViolation } from './prohibitedItems.js';

const SAFE_OWNER_SELECT = 'fullName profileImage department academicYear verificationStatus';

function escapeRegex(input) {
  return String(input).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildListingSlug(title) {
  const base = String(title || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'item'}-${suffix}`;
}

function assertAllowedMarketplaceCategory(category) {
  if (!MARKETPLACE_CATEGORIES.includes(category)) {
    throw new ApiError(
      400,
      `Category "${category}" is not a valid CampusX marketplace category.`,
      'INVALID_MARKETPLACE_CATEGORY'
    );
  }
}

export function assertNoProhibitedContent(payload) {
  const violation = findProhibitedItemViolation(payload);
  if (violation.prohibited) {
    throw new ApiError(400, violation.reason, 'PROHIBITED_ITEM_REJECTED');
  }
}

async function ensureActiveCollegeIfAssigned(collegeId) {
  if (!collegeId) return null;
  const college = await College.findOne({ _id: collegeId, status: 'ACTIVE' }).select(
    '_id name storeName status'
  );
  if (!college) {
    throw new ApiError(403, 'Your registered college is currently inactive.', 'INACTIVE_COLLEGE');
  }
  return college;
}

async function findOwnedStudentListingOrFail(user, listingId) {
  const item = await RentalItem.findById(listingId)
    .populate('ownerId', SAFE_OWNER_SELECT)
    .populate('collegeId', 'name storeName');

  if (!item) {
    throw new ApiError(404, 'Marketplace listing not found.', 'LISTING_NOT_FOUND');
  }

  if (item.sellerType === 'COLLEGE') {
    throw new ApiError(
      403,
      'Official College Store listings can only be managed by authorized College Administrators.',
      'COLLEGE_STORE_ADMIN_ONLY'
    );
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

export async function createStudentMarketplaceListing(user, payload) {
  await assertConsentNotWithdrawn(
    user.id,
    DPDP_PURPOSE_KEYS.MARKETPLACE_TRANSACTIONS,
    'Marketplace transactions consent is withdrawn. Re-grant consent in Privacy Center to create new listings.'
  );

  const settings = await getEffectivePlatformSettings();
  const offersSale = payload.listingType === 'SALE' || payload.listingType === 'SALE_AND_RENT';
  const offersRent = payload.listingType === 'RENT' || payload.listingType === 'SALE_AND_RENT';

  if (offersSale && !settings.marketplaceSalesEnabled) {
    throw new ApiError(
      503,
      'Student marketplace sales are temporarily paused for maintenance.',
      'MARKETPLACE_SALES_DISABLED'
    );
  }
  if (offersRent && !settings.rentalsEnabled) {
    throw new ApiError(
      503,
      'Rental listing creation is temporarily paused for platform maintenance.',
      'RENTALS_FEATURE_DISABLED'
    );
  }

  assertNoProhibitedContent(payload);
  assertAllowedMarketplaceCategory(payload.category);

  if (offersSale && payload.condition === 'NEW') {
    throw new ApiError(
      400,
      'Student second-hand sale listings must use LIKE_NEW, GOOD, or FAIR condition.',
      'INVALID_USED_CONDITION'
    );
  }

  if (payload.ownershipDeclared === false) {
    throw new ApiError(
      400,
      'You must confirm personal ownership of the item before creating a listing.',
      'OWNERSHIP_DECLARATION_REQUIRED'
    );
  }

  const collegeId = user?.collegeId ?? null;
  await ensureActiveCollegeIfAssigned(collegeId);

  const stockQuantity = Number.isInteger(payload.stockQuantity) ? payload.stockQuantity : 1;

  const item = await RentalItem.create({
    title: payload.title,
    slug: buildListingSlug(payload.title),
    description: payload.description,
    category: payload.category,
    subcategory: payload.subcategory ?? '',
    brand: payload.brand ?? '',
    sellerType: 'STUDENT',
    listingType: payload.listingType,
    condition: payload.condition,
    salePricePaise: offersSale ? payload.salePricePaise : null,
    pricing: {
      perDayPaise: offersRent ? payload.pricing?.perDayPaise : null,
      perWeekPaise: offersRent ? payload.pricing?.perWeekPaise ?? null : null,
    },
    depositPaise: offersRent ? payload.depositPaise ?? 0 : 0,
    stockQuantity,
    availableQuantity: stockQuantity,
    reservedQuantity: 0,
    soldQuantity: 0,
    minRentalDays: payload.minRentalDays ?? 1,
    maxRentalDays: payload.maxRentalDays ?? 30,
    pickupLocation: payload.pickupLocation,
    pickupInstructions: payload.pickupInstructions ?? '',
    ownershipDeclared: true,
    images: [],
    ownerId: user.id,
    createdBy: user.id,
    collegeId,
    moderationStatus: 'DRAFT',
    status: 'DRAFT',
  });

  await item.populate('ownerId', SAFE_OWNER_SELECT);
  await item.populate('collegeId', 'name storeName');

  return sanitizeRentalItem(item);
}

export async function updateStudentMarketplaceListing(user, listingId, payload) {
  const item = await findOwnedStudentListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(400, 'Archived listings cannot be edited.', 'LISTING_ARCHIVED');
  }

  assertNoProhibitedContent({
    category: payload.category ?? item.category,
    subcategory: payload.subcategory ?? item.subcategory,
    title: payload.title ?? item.title,
    description: payload.description ?? item.description,
    brand: payload.brand ?? item.brand,
  });

  if (payload.category !== undefined) {
    assertAllowedMarketplaceCategory(payload.category);
  }

  const nextListingType = payload.listingType ?? item.listingType;
  const offersSale = nextListingType === 'SALE' || nextListingType === 'SALE_AND_RENT';
  const offersRent = nextListingType === 'RENT' || nextListingType === 'SALE_AND_RENT';
  const nextCondition = payload.condition ?? item.condition;

  if (offersSale && nextCondition === 'NEW') {
    throw new ApiError(
      400,
      'Student second-hand sale listings must use LIKE_NEW, GOOD, or FAIR condition.',
      'INVALID_USED_CONDITION'
    );
  }

  const [openBookingsCount, openOrdersCount] = await Promise.all([
    Booking.countDocuments({
      itemId: item._id,
      status: { $in: ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING', 'CONFIRMED', 'ACTIVE', 'RETURN_REQUESTED', 'DISPUTED'] },
    }),
    PurchaseOrder.countDocuments({
      'items.listingId': item._id,
      orderStatus: { $in: ['PENDING_PAYMENT', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'DISPUTED'] },
    }),
  ]);

  if (openBookingsCount > 0 || openOrdersCount > 0) {
    const blockedFields = ['listingType', 'salePricePaise', 'pricing', 'depositPaise', 'condition'];
    if (blockedFields.some((f) => payload[f] !== undefined)) {
      throw new ApiError(
        409,
        'Price, condition, and listing type cannot be changed while orders or bookings are active.',
        'ACTIVE_TRANSACTIONS_LOCKED'
      );
    }
  }

  if (payload.title !== undefined) item.title = payload.title;
  if (payload.description !== undefined) item.description = payload.description;
  if (payload.category !== undefined) item.category = payload.category;
  if (payload.subcategory !== undefined) item.subcategory = payload.subcategory;
  if (payload.brand !== undefined) item.brand = payload.brand;
  if (payload.condition !== undefined) item.condition = payload.condition;
  if (payload.listingType !== undefined) item.listingType = payload.listingType;

  if (payload.salePricePaise !== undefined) {
    item.salePricePaise = offersSale ? payload.salePricePaise : null;
  } else if (!offersSale) {
    item.salePricePaise = null;
  }

  if (payload.pricing !== undefined) {
    item.pricing.perDayPaise = offersRent ? payload.pricing.perDayPaise : null;
    item.pricing.perWeekPaise = offersRent ? payload.pricing.perWeekPaise ?? null : null;
  } else if (!offersRent) {
    item.pricing.perDayPaise = null;
    item.pricing.perWeekPaise = null;
  }

  if (payload.depositPaise !== undefined) item.depositPaise = offersRent ? payload.depositPaise : 0;
  if (payload.minRentalDays !== undefined) item.minRentalDays = payload.minRentalDays;
  if (payload.maxRentalDays !== undefined) item.maxRentalDays = payload.maxRentalDays;
  if (payload.pickupLocation !== undefined) item.pickupLocation = payload.pickupLocation;
  if (payload.pickupInstructions !== undefined) item.pickupInstructions = payload.pickupInstructions;

  if (payload.stockQuantity !== undefined) {
    const committed = (item.reservedQuantity || 0) + (item.soldQuantity || 0);
    if (payload.stockQuantity < committed) {
      throw new ApiError(
        400,
        `Stock quantity cannot be less than already reserved/sold units (${committed}).`,
        'INVALID_STOCK_QUANTITY'
      );
    }
    item.stockQuantity = payload.stockQuantity;
    item.availableQuantity = payload.stockQuantity - committed;
  }

  // Re-submitting an edited rejected listing resets moderation cleanly when details change
  if (item.moderationStatus === 'REJECTED') {
    item.moderationStatus = 'DRAFT';
    item.moderationReason = '';
  }

  await item.save();
  return sanitizeRentalItem(item);
}

export async function uploadStudentListingImages(user, listingId, files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new ApiError(400, 'Select at least one image file to upload.', 'IMAGE_REQUIRED');
  }

  const item = await findOwnedStudentListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(400, 'Cannot upload images to an archived listing.', 'LISTING_ARCHIVED');
  }

  if (item.images.length + files.length > 5) {
    throw new ApiError(
      400,
      `A listing can have at most 5 images. You currently have ${item.images.length}.`,
      'IMAGE_LIMIT_EXCEEDED'
    );
  }

  const uploadedImages = [];
  try {
    for (const file of files) {
      const saved = await storageService.uploadImage({
        buffer: file.buffer,
        mimetype: file.mimetype,
        folder: 'campusx/marketplace',
      });
      uploadedImages.push({
        url: saved.url,
        publicId: saved.publicId,
        storageProvider: saved.storageProvider,
        alt: `${item.title} photo`,
      });
    }

    item.images.push(...uploadedImages);
    await item.save();
    return sanitizeRentalItem(item);
  } catch (error) {
    await Promise.allSettled(
      uploadedImages.map((img) =>
        storageService.deleteImage({
          publicId: img.publicId,
          storageProvider: img.storageProvider,
        })
      )
    );
    throw error;
  }
}

export async function removeStudentListingImage(user, listingId, imageId) {
  const item = await findOwnedStudentListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(400, 'Cannot modify images on an archived listing.', 'LISTING_ARCHIVED');
  }

  const targetImage = item.images.id(imageId);
  if (!targetImage) {
    throw new ApiError(404, 'Listing image not found.', 'IMAGE_NOT_FOUND');
  }

  const imageSnapshot = {
    publicId: targetImage.publicId,
    storageProvider: targetImage.storageProvider,
  };

  item.images.pull(targetImage._id);
  let autoPaused = false;
  if (item.status === 'ACTIVE' && item.images.length === 0) {
    item.status = 'PAUSED';
    autoPaused = true;
  }

  await item.save();
  await storageService.deleteImage(imageSnapshot).catch(() => {});

  return {
    item: sanitizeRentalItem(item),
    autoPaused,
  };
}

export async function reorderStudentListingImages(user, listingId, imageIds) {
  const item = await findOwnedStudentListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(400, 'Cannot reorder images on an archived listing.', 'LISTING_ARCHIVED');
  }

  const currentIds = item.images.map((img) => String(img._id));
  const uniqueRequested = new Set(imageIds);
  if (
    imageIds.length !== currentIds.length ||
    uniqueRequested.size !== currentIds.length ||
    !currentIds.every((id) => uniqueRequested.has(id))
  ) {
    throw new ApiError(
      400,
      'Image reorder list must contain every existing image ID exactly once.',
      'INVALID_IMAGE_ORDER'
    );
  }

  const byId = new Map(item.images.map((img) => [String(img._id), img]));
  item.images = imageIds.map((id) => byId.get(id));
  await item.save();

  return sanitizeRentalItem(item);
}

export async function submitStudentListingForModeration(user, listingId) {
  const item = await findOwnedStudentListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(400, 'Archived listings cannot be submitted for moderation.', 'LISTING_ARCHIVED');
  }
  if (item.moderationStatus === 'SUSPENDED') {
    throw new ApiError(403, 'Suspended listings cannot be resubmitted directly.', 'LISTING_SUSPENDED');
  }
  if (!item.images || item.images.length < 1) {
    throw new ApiError(
      400,
      'Upload at least 1 product photograph before submitting your listing for approval.',
      'LISTING_IMAGES_REQUIRED'
    );
  }

  assertNoProhibitedContent(item);

  item.moderationStatus = 'PENDING_APPROVAL';
  item.moderationReason = '';
  item.status = 'DRAFT';
  await item.save();

  return sanitizeRentalItem(item);
}

export async function changeStudentListingStatus(user, listingId, nextStatus) {
  const item = await findOwnedStudentListingOrFail(user, listingId);

  if (item.status === 'ARCHIVED') {
    throw new ApiError(400, 'Archived listings cannot be reactivated.', 'LISTING_ARCHIVED');
  }

  if (item.moderationStatus !== 'APPROVED') {
    throw new ApiError(
      409,
      `Listing must be approved by an administrator before activating (current moderation status: ${item.moderationStatus}).`,
      'LISTING_NOT_APPROVED'
    );
  }

  if (nextStatus === 'ACTIVE' && (!item.images || item.images.length < 1)) {
    throw new ApiError(
      400,
      'At least 1 product image is required for an active listing.',
      'LISTING_IMAGES_REQUIRED'
    );
  }

  item.status = nextStatus;
  await item.save();

  return sanitizeRentalItem(item);
}

export async function archiveStudentListing(user, listingId) {
  const item = await findOwnedStudentListingOrFail(user, listingId);

  const [openBookingsCount, openOrdersCount] = await Promise.all([
    Booking.countDocuments({
      itemId: item._id,
      status: { $in: ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING', 'CONFIRMED', 'ACTIVE', 'RETURN_REQUESTED', 'DISPUTED'] },
    }),
    PurchaseOrder.countDocuments({
      'items.listingId': item._id,
      orderStatus: { $in: ['PENDING_PAYMENT', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'DISPUTED'] },
    }),
  ]);

  if (openBookingsCount > 0 || openOrdersCount > 0) {
    throw new ApiError(
      409,
      'Cannot archive a listing while bookings or purchase orders remain open.',
      'ACTIVE_TRANSACTIONS_EXIST'
    );
  }

  item.status = 'ARCHIVED';
  await item.save();

  return sanitizeRentalItem(item);
}

export async function listMarketplaceProducts(user, query) {
  const collegeId = user?.collegeId ?? null;
  if (!collegeId) {
    throw new ApiError(
      403,
      'Verified college assignment is required to browse marketplace products.',
      'COLLEGE_SCOPE_REQUIRED'
    );
  }

  const filter = {
    collegeId,
    status: 'ACTIVE',
    moderationStatus: 'APPROVED',
  };

  if (query.sellerType) {
    filter.sellerType = query.sellerType;
  }

  if (query.listingType) {
    filter.listingType = query.listingType;
  } else if (query.mode === 'buy') {
    filter.listingType = { $in: ['SALE', 'SALE_AND_RENT'] };
  } else if (query.mode === 'rent') {
    filter.listingType = { $in: ['RENT', 'SALE_AND_RENT'] };
  }

  if (query.category) {
    filter.category = query.category;
  }
  if (query.condition) {
    filter.condition = query.condition;
  }
  if (query.inStockOnly) {
    filter.availableQuantity = { $gt: 0 };
  }

  const priceField = query.mode === 'buy' ? 'salePricePaise' : 'pricing.perDayPaise';
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter[priceField] = {};
    if (query.minPrice !== undefined) filter[priceField].$gte = query.minPrice;
    if (query.maxPrice !== undefined) filter[priceField].$lte = query.maxPrice;
  }

  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ title: rx }, { description: rx }, { brand: rx }, { subcategory: rx }];
  }

  const sortMap = {
    newest: { createdAt: -1 },
    price_asc: { [priceField]: 1, createdAt: -1 },
    price_desc: { [priceField]: -1, createdAt: -1 },
  };
  const sortOrder = sortMap[query.sort] || sortMap.newest;
  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    RentalItem.find(filter)
      .populate('ownerId', SAFE_OWNER_SELECT)
      .populate('collegeId', 'name storeName')
      .sort(sortOrder)
      .skip(skip)
      .limit(query.limit)
      .lean(),
    RentalItem.countDocuments(filter),
  ]);

  return {
    items: items.map(sanitizeRentalItem),
    pagination: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

export async function getMarketplaceProductById(user, listingId) {
  const item = await RentalItem.findById(listingId)
    .populate('ownerId', SAFE_OWNER_SELECT)
    .populate('collegeId', 'name storeName');

  if (!item) {
    throw new ApiError(404, 'Product listing not found.', 'LISTING_NOT_FOUND');
  }

  const itemCollegeId = item.collegeId?._id ? String(item.collegeId._id) : item.collegeId ? String(item.collegeId) : null;
  const userCollegeId = user?.collegeId ? String(user.collegeId) : null;
  if (!userCollegeId || itemCollegeId !== userCollegeId) {
    throw new ApiError(
      403,
      'You cannot view products outside your registered college.',
      'COLLEGE_ACCESS_DENIED'
    );
  }

  const isOwner = item.sellerType === 'STUDENT' && String(item.ownerId?._id || item.ownerId) === String(user.id);
  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';

  if ((item.status !== 'ACTIVE' || item.moderationStatus !== 'APPROVED') && !isOwner && !isAdmin) {
    throw new ApiError(404, 'Product listing is unavailable.', 'LISTING_UNAVAILABLE');
  }

  return sanitizeRentalItem(item);
}

export async function listStudentMarketplaceListings(user, query) {
  const filter = {
    ownerId: user.id,
    sellerType: 'STUDENT',
  };

  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  if (query.tab === 'active') {
    filter.status = 'ACTIVE';
    filter.moderationStatus = 'APPROVED';
  } else if (query.tab === 'pending') {
    filter.moderationStatus = 'PENDING_APPROVAL';
  } else if (query.tab === 'sold') {
    filter.soldQuantity = { $gt: 0 };
  } else if (query.tab === 'rentals') {
    filter.listingType = { $in: ['RENT', 'SALE_AND_RENT'] };
  } else if (query.tab === 'rejected') {
    filter.moderationStatus = { $in: ['REJECTED', 'SUSPENDED'] };
  }

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    RentalItem.find(filter)
      .populate('ownerId', SAFE_OWNER_SELECT)
      .populate('collegeId', 'name storeName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    RentalItem.countDocuments(filter),
  ]);

  return {
    items: items.map(sanitizeRentalItem),
    pagination: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

export async function getStudentMarketplaceSummary(user) {
  const [
    totalProducts,
    activeListings,
    pendingApproval,
    rejectedOrSuspended,
    soldItems,
    rentalProducts,
    buyerOrdersCount,
    sellerOrdersCount,
    completedSalesAgg,
  ] = await Promise.all([
    RentalItem.countDocuments({ ownerId: user.id, sellerType: 'STUDENT', status: { $ne: 'ARCHIVED' } }),
    RentalItem.countDocuments({ ownerId: user.id, sellerType: 'STUDENT', status: 'ACTIVE', moderationStatus: 'APPROVED' }),
    RentalItem.countDocuments({ ownerId: user.id, sellerType: 'STUDENT', moderationStatus: 'PENDING_APPROVAL' }),
    RentalItem.countDocuments({ ownerId: user.id, sellerType: 'STUDENT', moderationStatus: { $in: ['REJECTED', 'SUSPENDED'] } }),
    RentalItem.countDocuments({ ownerId: user.id, sellerType: 'STUDENT', soldQuantity: { $gt: 0 } }),
    RentalItem.countDocuments({ ownerId: user.id, sellerType: 'STUDENT', listingType: { $in: ['RENT', 'SALE_AND_RENT'] }, status: { $ne: 'ARCHIVED' } }),
    PurchaseOrder.countDocuments({ buyerId: user.id }),
    PurchaseOrder.countDocuments({ sellerId: user.id, sellerType: 'STUDENT' }),
    PurchaseOrder.aggregate([
      {
        $match: {
          sellerId: new mongoose.Types.ObjectId(String(user.id)),
          sellerType: 'STUDENT',
          paymentStatus: 'PAID',
          orderStatus: { $in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED'] },
        },
      },
      {
        $group: {
          _id: null,
          grossSalesPaise: { $sum: '$totalPaise' },
          ordersCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  return {
    counts: {
      totalProducts,
      activeListings,
      pendingApproval,
      rejectedOrSuspended,
      soldItems,
      rentalProducts,
      buyerOrdersCount,
      sellerOrdersCount,
    },
    reporting: {
      grossSalesPaise: completedSalesAgg[0]?.grossSalesPaise || 0,
      paidSalesCount: completedSalesAgg[0]?.ordersCount || 0,
      isSimulatedTestMode: true,
      note: 'Simulated / Test Mode gross sales only. Real payouts and settlements are not active.',
    },
  };
}
