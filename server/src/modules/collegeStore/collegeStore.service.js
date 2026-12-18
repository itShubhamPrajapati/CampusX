import mongoose from 'mongoose';
import { Booking } from '../../models/Booking.js';
import { College } from '../../models/College.js';
import { PurchaseOrder, sanitizePurchaseOrder } from '../../models/PurchaseOrder.js';
import {
  MARKETPLACE_CATEGORIES,
  RentalItem,
  sanitizeRentalItem,
} from '../../models/RentalItem.js';
import { storageService } from '../../services/storage/storage.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAuditLog } from '../admin/adminAudit.service.js';
import { applyScopeMatch, resolveAdminCollegeScope } from '../admin/adminScope.js';
import { getEffectivePlatformSettings } from '../admin/platformSettings.service.js';
import { assertNoProhibitedContent, buildListingSlug } from '../marketplace/marketplace.service.js';

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

function assertAuthorizedCollegeStoreScope(adminUser, requestedCollegeId = null) {
  const scope = resolveAdminCollegeScope(adminUser, requestedCollegeId);
  if (!scope.collegeId) {
    throw new ApiError(
      400,
      'Select an assigned active college before managing Official College Store inventory.',
      'COLLEGE_SCOPE_REQUIRED'
    );
  }
  return scope;
}

export async function getCollegeStoreInfo(user) {
  const collegeId = user?.collegeId ?? null;
  if (!collegeId) {
    throw new ApiError(403, 'Verified college assignment is required.', 'COLLEGE_SCOPE_REQUIRED');
  }

  const [college, settings, activeProductsCount, activeRentalsCount] = await Promise.all([
    College.findOne({ _id: collegeId, status: 'ACTIVE' }).select('name storeName storeDescription').lean(),
    getEffectivePlatformSettings(),
    RentalItem.countDocuments({
      collegeId,
      sellerType: 'COLLEGE',
      status: 'ACTIVE',
      moderationStatus: 'APPROVED',
      listingType: { $in: ['SALE', 'SALE_AND_RENT'] },
    }),
    RentalItem.countDocuments({
      collegeId,
      sellerType: 'COLLEGE',
      status: 'ACTIVE',
      moderationStatus: 'APPROVED',
      listingType: { $in: ['RENT', 'SALE_AND_RENT'] },
    }),
  ]);

  if (!college) {
    throw new ApiError(403, 'College is currently inactive or unavailable.', 'INACTIVE_COLLEGE');
  }

  return {
    collegeId: String(college._id),
    collegeName: college.name,
    storeName: college.storeName || `${college.name} Official Store`,
    storeDescription:
      college.storeDescription ||
      'Official institution-approved campus merchandise, lab kits, stationery, and authorized rental equipment.',
    isOfficialStore: true,
    verifiedInstitution: true,
    collegeStoreEnabled: settings.collegeStoreEnabled !== false,
    counts: {
      activeSaleProducts: activeProductsCount,
      activeRentalProducts: activeRentalsCount,
    },
  };
}

export async function listPublicCollegeStoreProducts(user, query) {
  const collegeId = user?.collegeId ?? null;
  if (!collegeId) {
    throw new ApiError(403, 'Verified college assignment is required.', 'COLLEGE_SCOPE_REQUIRED');
  }

  const filter = {
    collegeId,
    sellerType: 'COLLEGE',
    status: 'ACTIVE',
    moderationStatus: 'APPROVED',
  };

  if (query.listingType && query.listingType !== 'ALL') {
    filter.listingType = query.listingType;
  }
  if (query.category) {
    filter.category = query.category;
  }
  if (query.inStockOnly) {
    filter.availableQuantity = { $gt: 0 };
  }

  const priceField = query.listingType === 'RENT' ? 'pricing.perDayPaise' : 'salePricePaise';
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

export async function getPublicCollegeStoreProductById(user, listingId) {
  const collegeId = user?.collegeId ?? null;
  if (!collegeId) {
    throw new ApiError(403, 'Verified college assignment is required.', 'COLLEGE_SCOPE_REQUIRED');
  }

  const item = await RentalItem.findOne({
    _id: listingId,
    collegeId,
    sellerType: 'COLLEGE',
    status: 'ACTIVE',
    moderationStatus: 'APPROVED',
  }).populate('collegeId', 'name storeName');

  if (!item) {
    throw new ApiError(404, 'Official College Store product not found.', 'STORE_PRODUCT_NOT_FOUND');
  }

  return sanitizeRentalItem(item);
}

export async function adminCreateCollegeStoreProduct(adminUser, payload) {
  const scope = assertAuthorizedCollegeStoreScope(adminUser);

  assertNoProhibitedContent(payload);
  if (!MARKETPLACE_CATEGORIES.includes(payload.category)) {
    throw new ApiError(400, `Invalid store category "${payload.category}".`, 'INVALID_MARKETPLACE_CATEGORY');
  }

  const offersSale = payload.listingType === 'SALE' || payload.listingType === 'SALE_AND_RENT';
  const offersRent = payload.listingType === 'RENT' || payload.listingType === 'SALE_AND_RENT';

  if (offersSale && payload.condition !== 'NEW') {
    throw new ApiError(400, 'Official College Store sale products must be NEW.', 'INVALID_STORE_CONDITION');
  }

  const college = await College.findOne({ _id: scope.collegeId, status: 'ACTIVE' }).select('name storeName');
  if (!college) {
    throw new ApiError(403, 'Assigned college is inactive.', 'INACTIVE_COLLEGE');
  }

  const stockQuantity = Number.isInteger(payload.stockQuantity) ? payload.stockQuantity : 10;

  const item = await RentalItem.create({
    title: payload.title,
    slug: buildListingSlug(payload.title),
    description: payload.description,
    category: payload.category,
    subcategory: payload.subcategory ?? '',
    brand: payload.brand || college.storeName || `${college.name} Official Store`,
    sellerType: 'COLLEGE',
    listingType: payload.listingType,
    condition: offersSale ? 'NEW' : payload.condition || 'NEW',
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
    lowStockThreshold: payload.lowStockThreshold ?? 3,
    minRentalDays: payload.minRentalDays ?? 1,
    maxRentalDays: payload.maxRentalDays ?? 30,
    pickupLocation: payload.pickupLocation,
    pickupInstructions: payload.pickupInstructions ?? '',
    ownershipDeclared: true,
    images: [],
    ownerId: adminUser.id,
    createdBy: adminUser.id,
    collegeId: college._id,
    moderationStatus: 'APPROVED',
    status: 'DRAFT',
  });

  await recordAuditLog({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: college._id,
    action: 'COLLEGE_STORE_PRODUCT_CREATED',
    targetType: 'RENTAL_ITEM',
    targetId: String(item._id),
    reason: `Created official College Store product "${item.title}" (${item.listingType})`,
  });

  await item.populate('collegeId', 'name storeName');
  return sanitizeRentalItem(item);
}

async function findScopedCollegeStoreItem(adminUser, listingId) {
  const scope = resolveAdminCollegeScope(adminUser);
  const item = await RentalItem.findById(listingId).populate('collegeId', 'name storeName');
  if (!item || item.sellerType !== 'COLLEGE') {
    throw new ApiError(404, 'Official College Store product not found.', 'STORE_PRODUCT_NOT_FOUND');
  }
  if (!scope.isGlobal && (!item.collegeId || String(item.collegeId._id || item.collegeId) !== scope.collegeIdStr)) {
    throw new ApiError(
      403,
      'You cannot manage Official College Store inventory outside your assigned college.',
      'CROSS_COLLEGE_ADMIN_FORBIDDEN'
    );
  }
  return item;
}

export async function adminUpdateCollegeStoreProduct(adminUser, listingId, payload) {
  const item = await findScopedCollegeStoreItem(adminUser, listingId);

  assertNoProhibitedContent({
    category: payload.category ?? item.category,
    subcategory: payload.subcategory ?? item.subcategory,
    title: payload.title ?? item.title,
    description: payload.description ?? item.description,
    brand: payload.brand ?? item.brand,
  });

  const nextListingType = payload.listingType ?? item.listingType;
  const offersSale = nextListingType === 'SALE' || nextListingType === 'SALE_AND_RENT';
  const offersRent = nextListingType === 'RENT' || nextListingType === 'SALE_AND_RENT';
  const nextCondition = payload.condition ?? item.condition;

  if (offersSale && nextCondition !== 'NEW') {
    throw new ApiError(400, 'Official College Store sale products must remain NEW.', 'INVALID_STORE_CONDITION');
  }

  if (payload.title !== undefined) item.title = payload.title;
  if (payload.description !== undefined) item.description = payload.description;
  if (payload.category !== undefined) item.category = payload.category;
  if (payload.subcategory !== undefined) item.subcategory = payload.subcategory;
  if (payload.brand !== undefined) item.brand = payload.brand;
  if (payload.listingType !== undefined) item.listingType = payload.listingType;
  if (payload.condition !== undefined) item.condition = payload.condition;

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
  if (payload.lowStockThreshold !== undefined) item.lowStockThreshold = payload.lowStockThreshold;
  if (payload.minRentalDays !== undefined) item.minRentalDays = payload.minRentalDays;
  if (payload.maxRentalDays !== undefined) item.maxRentalDays = payload.maxRentalDays;
  if (payload.pickupLocation !== undefined) item.pickupLocation = payload.pickupLocation;
  if (payload.pickupInstructions !== undefined) item.pickupInstructions = payload.pickupInstructions;

  if (payload.stockQuantity !== undefined) {
    const committed = (item.reservedQuantity || 0) + (item.soldQuantity || 0);
    if (payload.stockQuantity < committed) {
      throw new ApiError(
        400,
        `Stock quantity cannot be less than reserved + sold inventory (${committed}).`,
        'INVALID_STOCK_QUANTITY'
      );
    }
    item.stockQuantity = payload.stockQuantity;
    item.availableQuantity = payload.stockQuantity - committed;
  }

  await item.save();

  await recordAuditLog({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: item.collegeId?._id || item.collegeId,
    action: 'COLLEGE_STORE_PRODUCT_UPDATED',
    targetType: 'RENTAL_ITEM',
    targetId: String(item._id),
    reason: `Updated Official College Store product "${item.title}"`,
  });

  return sanitizeRentalItem(item);
}

export async function adminUploadCollegeStoreImages(adminUser, listingId, files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new ApiError(400, 'Select at least one product image to upload.', 'IMAGE_REQUIRED');
  }

  const item = await findScopedCollegeStoreItem(adminUser, listingId);
  if (item.images.length + files.length > 5) {
    throw new ApiError(400, 'A product can have at most 5 images.', 'IMAGE_LIMIT_EXCEEDED');
  }

  const uploaded = [];
  try {
    for (const file of files) {
      const saved = await storageService.uploadImage({
        buffer: file.buffer,
        mimetype: file.mimetype,
        folder: 'campusx/college-store',
      });
      uploaded.push({
        url: saved.url,
        publicId: saved.publicId,
        storageProvider: saved.storageProvider,
        alt: `${item.title} official store photo`,
      });
    }
    item.images.push(...uploaded);
    await item.save();
    return sanitizeRentalItem(item);
  } catch (err) {
    await Promise.allSettled(
      uploaded.map((img) =>
        storageService.deleteImage({ publicId: img.publicId, storageProvider: img.storageProvider })
      )
    );
    throw err;
  }
}

export async function adminRemoveCollegeStoreImage(adminUser, listingId, imageId) {
  const item = await findScopedCollegeStoreItem(adminUser, listingId);
  const target = item.images.id(imageId);
  if (!target) {
    throw new ApiError(404, 'Product image not found.', 'IMAGE_NOT_FOUND');
  }

  const snapshot = { publicId: target.publicId, storageProvider: target.storageProvider };
  item.images.pull(target._id);
  if (item.status === 'ACTIVE' && item.images.length === 0) {
    item.status = 'PAUSED';
  }
  await item.save();
  await storageService.deleteImage(snapshot).catch(() => {});

  return { item: sanitizeRentalItem(item) };
}

export async function adminPublishCollegeStoreProduct(adminUser, listingId) {
  const item = await findScopedCollegeStoreItem(adminUser, listingId);
  if (!item.images || item.images.length < 1) {
    throw new ApiError(
      400,
      'Upload at least 1 product image before publishing a College Store product.',
      'LISTING_IMAGES_REQUIRED'
    );
  }

  item.status = 'ACTIVE';
  item.moderationStatus = 'APPROVED';
  item.moderatedById = adminUser.id;
  item.moderatedAt = new Date();
  await item.save();

  await recordAuditLog({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: item.collegeId?._id || item.collegeId,
    action: 'COLLEGE_STORE_PRODUCT_PUBLISHED',
    targetType: 'RENTAL_ITEM',
    targetId: String(item._id),
    reason: `Published Official College Store product "${item.title}"`,
  });

  return sanitizeRentalItem(item);
}

export async function adminChangeCollegeStoreProductStatus(adminUser, listingId, nextStatus) {
  const item = await findScopedCollegeStoreItem(adminUser, listingId);
  if (nextStatus === 'ACTIVE' && (!item.images || item.images.length < 1)) {
    throw new ApiError(
      400,
      'Upload at least 1 image before activating a store product.',
      'LISTING_IMAGES_REQUIRED'
    );
  }

  const prevStatus = item.status;
  item.status = nextStatus;
  item.moderationStatus = 'APPROVED';
  await item.save();

  await recordAuditLog({
    actorId: adminUser.id,
    actorRole: adminUser.role,
    collegeId: item.collegeId?._id || item.collegeId,
    action: 'COLLEGE_STORE_PRODUCT_STATUS_CHANGED',
    targetType: 'RENTAL_ITEM',
    targetId: String(item._id),
    reason: `${prevStatus} -> ${nextStatus}`,
  });

  return sanitizeRentalItem(item);
}

export async function adminListCollegeStoreProducts(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  let filter = applyScopeMatch({ sellerType: 'COLLEGE' }, scope);

  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }
  if (query.listingType && query.listingType !== 'ALL') {
    filter.listingType = query.listingType;
  }
  if (query.lowStockOnly) {
    filter.$expr = { $lte: ['$availableQuantity', '$lowStockThreshold'] };
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ title: rx }, { description: rx }, { brand: rx }, { subcategory: rx }];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    RentalItem.find(filter)
      .populate('collegeId', 'name storeName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    RentalItem.countDocuments(filter),
  ]);

  return {
    items: docs.map(sanitizeRentalItem),
    pagination: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

export async function adminListCollegeStoreOrders(adminUser, query) {
  const scope = resolveAdminCollegeScope(adminUser, query.collegeId);
  let filter = applyScopeMatch({}, scope);

  if (query.sellerType && query.sellerType !== 'ALL') {
    filter.sellerType = query.sellerType;
  }
  if (query.status && query.status !== 'ALL') {
    filter.orderStatus = query.status;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    PurchaseOrder.find(filter)
      .populate('buyerId', 'fullName department academicYear profileImage')
      .populate('sellerId', 'fullName department academicYear profileImage')
      .populate('collegeId', 'name storeName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    PurchaseOrder.countDocuments(filter),
  ]);

  return {
    orders: docs.map(sanitizePurchaseOrder),
    pagination: buildPaginationMeta({ page: query.page, limit: query.limit, total }),
  };
}

export async function adminGetCollegeStoreAnalytics(adminUser, requestedCollegeId = null) {
  const scope = resolveAdminCollegeScope(adminUser, requestedCollegeId);
  const storeMatch = applyScopeMatch({ sellerType: 'COLLEGE' }, scope);
  const collegeMatchObjId = scope.collegeId
    ? { collegeId: new mongoose.Types.ObjectId(String(scope.collegeId)) }
    : {};

  const [
    totalActiveProducts,
    inventoryAgg,
    lowStockDocs,
    orderBreakdownAgg,
    storeSalesAgg,
    collegeRentalAgg,
    studentSalesAgg,
  ] = await Promise.all([
    RentalItem.countDocuments({ ...storeMatch, status: 'ACTIVE' }),
    RentalItem.aggregate([
      { $match: { ...collegeMatchObjId, sellerType: 'COLLEGE', status: { $ne: 'ARCHIVED' } } },
      {
        $group: {
          _id: null,
          totalStockUnits: { $sum: '$stockQuantity' },
          availableUnits: { $sum: '$availableQuantity' },
          reservedUnits: { $sum: '$reservedQuantity' },
          soldUnits: { $sum: '$soldQuantity' },
        },
      },
    ]),
    RentalItem.find({
      ...storeMatch,
      status: { $ne: 'ARCHIVED' },
      $expr: { $lte: ['$availableQuantity', '$lowStockThreshold'] },
    })
      .populate('collegeId', 'name storeName')
      .sort({ availableQuantity: 1 })
      .limit(15)
      .lean(),
    PurchaseOrder.aggregate([
      { $match: { ...collegeMatchObjId, sellerType: 'COLLEGE' } },
      {
        $group: {
          _id: '$orderStatus',
          count: { $sum: 1 },
          totalPaise: { $sum: '$totalPaise' },
        },
      },
    ]),
    PurchaseOrder.aggregate([
      {
        $match: {
          ...collegeMatchObjId,
          sellerType: 'COLLEGE',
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
    Booking.aggregate([
      {
        $match: {
          ...collegeMatchObjId,
          sellerType: 'COLLEGE',
          status: { $in: ['CONFIRMED', 'ACTIVE', 'RETURN_REQUESTED', 'COMPLETED'] },
        },
      },
      {
        $group: {
          _id: null,
          rentalRevenuePaise: { $sum: '$priceSnapshot.rentalTotalPaise' },
          bookingsCount: { $sum: 1 },
        },
      },
    ]),
    PurchaseOrder.aggregate([
      {
        $match: {
          ...collegeMatchObjId,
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

  const statusMap = {};
  for (const row of orderBreakdownAgg) {
    statusMap[row._id] = row.count;
  }

  return {
    reportingDisclaimer:
      'Test Mode / Simulated reporting only. Figures reflect gross sales and order counts, not settled bank payouts or net earnings.',
    inventory: {
      totalActiveProducts,
      totalStockUnits: inventoryAgg[0]?.totalStockUnits || 0,
      availableUnits: inventoryAgg[0]?.availableUnits || 0,
      reservedUnits: inventoryAgg[0]?.reservedUnits || 0,
      soldUnits: inventoryAgg[0]?.soldUnits || 0,
      lowStockCount: lowStockDocs.length,
      lowStockProducts: lowStockDocs.map(sanitizeRentalItem),
    },
    orders: {
      pendingPayment: statusMap.PENDING_PAYMENT || 0,
      confirmed: statusMap.CONFIRMED || 0,
      preparing: statusMap.PREPARING || 0,
      readyForPickup: statusMap.READY_FOR_PICKUP || 0,
      completed: statusMap.COMPLETED || 0,
      cancelled: statusMap.CANCELLED || 0,
      refundRequests: (statusMap.REFUND_PENDING || 0) + (statusMap.REFUNDED || 0),
    },
    grossReporting: {
      collegeStoreGrossSalesPaise: storeSalesAgg[0]?.grossSalesPaise || 0,
      collegeStorePaidOrders: storeSalesAgg[0]?.ordersCount || 0,
      collegeRentalGrossRevenuePaise: collegeRentalAgg[0]?.rentalRevenuePaise || 0,
      collegeRentalBookingsCount: collegeRentalAgg[0]?.bookingsCount || 0,
      studentMarketplaceGrossSalesPaise: studentSalesAgg[0]?.grossSalesPaise || 0,
      studentMarketplacePaidOrders: studentSalesAgg[0]?.ordersCount || 0,
    },
  };
}

export async function adminListCollegeStoreBookings(adminUser, query = {}) {
  const collegeMatch = {};
  if (adminUser.role === 'ADMIN') {
    if (!adminUser.collegeId) {
      throw new ApiError(403, 'Administrator account is missing an assigned college scope.', 'ADMIN_COLLEGE_SCOPE_MISSING');
    }
    collegeMatch.collegeId = adminUser.collegeId;
  } else if (query.collegeId) {
    collegeMatch.collegeId = query.collegeId;
  }

  const filter = {
    ...collegeMatch,
    sellerType: 'COLLEGE',
  };
  if (query.status && query.status !== 'ALL') {
    filter.status = query.status;
  }

  const page = Number(query.page) > 0 ? Number(query.page) : 1;
  const limit = Number(query.limit) > 0 ? Math.min(Number(query.limit), 50) : 15;
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    Booking.find(filter)
      .populate('itemId', 'title category condition pickupLocation status images sellerType listingType')
      .populate('renterId', 'fullName department academicYear email')
      .populate('ownerId', 'fullName department')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Booking.countDocuments(filter),
  ]);

  const { sanitizeBooking } = await import('../../models/Booking.js');
  return {
    bookings: docs.map(sanitizeBooking),
    pagination: buildPaginationMeta({ page, limit, total }),
  };
}
