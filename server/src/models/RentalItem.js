import mongoose from 'mongoose';

export const RENTAL_CATEGORIES = [
  'ACADEMIC',
  'LABORATORY',
  'ENGINEERING',
  'PHOTOGRAPHY',
  'ELECTRONICS',
  'SPORTS',
  'OTHER',
];

export const MARKETPLACE_CATEGORIES = [
  ...RENTAL_CATEGORIES,
  'BOOKS',
  'ENGINEERING_BOOKS',
  'CALCULATORS',
  'LAPTOPS_ACCESSORIES',
  'CYCLES',
  'COLLEGE_SUPPLIES',
  'MERCHANDISE',
  'APPAREL',
  'STATIONERY',
  'EVENT_MATERIALS',
];

export const RENTAL_CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'];
export const PRODUCT_CONDITIONS = RENTAL_CONDITIONS;

export const RENTAL_STATUSES = ['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED'];
export const SELLER_TYPES = ['STUDENT', 'COLLEGE'];
export const LISTING_TYPES = ['SALE', 'RENT', 'SALE_AND_RENT'];
export const MODERATION_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
];

export const STORAGE_PROVIDERS = ['local', 'cloudinary'];

const integerValidator = {
  validator: (value) => Number.isInteger(value),
  message: '{PATH} must be an integer value',
};

const rentalImageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
    },
    publicId: {
      type: String,
      required: true,
      trim: true,
    },
    storageProvider: {
      type: String,
      enum: STORAGE_PROVIDERS,
      required: true,
    },
    alt: {
      type: String,
      trim: true,
      maxlength: 150,
      default: '',
    },
  },
  { _id: true }
);

const rentalItemSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Listing owner is required'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    sellerType: {
      type: String,
      enum: SELLER_TYPES,
      default: 'STUDENT',
      required: true,
    },
    listingType: {
      type: String,
      enum: LISTING_TYPES,
      default: 'RENT',
      required: true,
    },
    collegeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      default: null,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [100, 'Title must not exceed 100 characters'],
    },
    slug: {
      type: String,
      trim: true,
      maxlength: [140, 'Slug must not exceed 140 characters'],
      default: '',
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [20, 'Description must be at least 20 characters'],
      maxlength: [2000, 'Description must not exceed 2000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: MARKETPLACE_CATEGORIES,
        message: 'Invalid marketplace category',
      },
    },
    subcategory: {
      type: String,
      trim: true,
      maxlength: [80, 'Subcategory must not exceed 80 characters'],
      default: '',
    },
    brand: {
      type: String,
      trim: true,
      maxlength: [80, 'Brand must not exceed 80 characters'],
      default: '',
    },
    condition: {
      type: String,
      required: [true, 'Item condition is required'],
      enum: {
        values: RENTAL_CONDITIONS,
        message: 'Invalid item condition',
      },
    },
    images: {
      type: [rentalImageSchema],
      default: [],
      validate: {
        validator: (images) => images.length <= 5,
        message: 'A listing can have at most 5 images',
      },
    },
    salePricePaise: {
      type: Number,
      default: null,
      validate: {
        validator: (value) => value === null || (Number.isInteger(value) && value >= 1),
        message: 'Sale price must be a positive integer in paise',
      },
    },
    pricing: {
      perDayPaise: {
        type: Number,
        default: null,
        validate: {
          validator: (value) => value === null || (Number.isInteger(value) && value >= 1),
          message: 'Daily rental price must be a positive integer in paise',
        },
      },
      perWeekPaise: {
        type: Number,
        default: null,
        validate: {
          validator: (value) => value === null || (Number.isInteger(value) && value >= 1),
          message: 'Weekly rental price must be a positive integer in paise',
        },
      },
    },
    depositPaise: {
      type: Number,
      required: [true, 'Security deposit in paise is required'],
      default: 0,
      min: [0, 'Security deposit cannot be negative'],
      validate: integerValidator,
    },
    stockQuantity: {
      type: Number,
      default: 1,
      min: [0, 'Stock quantity cannot be negative'],
      validate: integerValidator,
    },
    availableQuantity: {
      type: Number,
      default: 1,
      min: [0, 'Available quantity cannot be negative'],
      validate: integerValidator,
    },
    reservedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Reserved quantity cannot be negative'],
      validate: integerValidator,
    },
    soldQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Sold quantity cannot be negative'],
      validate: integerValidator,
    },
    lowStockThreshold: {
      type: Number,
      default: 3,
      min: [0, 'Low stock threshold cannot be negative'],
      max: [100, 'Low stock threshold cannot exceed 100'],
      validate: integerValidator,
    },
    ownershipDeclared: {
      type: Boolean,
      default: true,
    },
    moderationStatus: {
      type: String,
      enum: MODERATION_STATUSES,
      default: 'APPROVED',
      required: true,
    },
    moderationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    moderatedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    moderatedAt: {
      type: Date,
      default: null,
    },
    minRentalDays: {
      type: Number,
      default: 1,
      min: [1, 'Minimum rental duration must be at least 1 day'],
      max: [30, 'Minimum rental duration cannot exceed 30 days'],
      validate: integerValidator,
    },
    maxRentalDays: {
      type: Number,
      default: 30,
      min: [1, 'Maximum rental duration must be at least 1 day'],
      max: [30, 'Maximum rental duration cannot exceed 30 days'],
      validate: integerValidator,
    },
    pickupLocation: {
      type: String,
      required: [true, 'Campus pickup location is required'],
      trim: true,
      minlength: [3, 'Pickup location must be at least 3 characters'],
      maxlength: [100, 'Pickup location must not exceed 100 characters'],
    },
    pickupInstructions: {
      type: String,
      trim: true,
      maxlength: [300, 'Pickup instructions must not exceed 300 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: RENTAL_STATUSES,
      default: 'DRAFT',
    },
    // Monotonic lock version incremented inside booking transactions to serialize concurrent reservations per item.
    bookingLockVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

rentalItemSchema.pre('validate', function validateHybridListing() {
  if (
    Number.isInteger(this.minRentalDays) &&
    Number.isInteger(this.maxRentalDays) &&
    this.maxRentalDays < this.minRentalDays
  ) {
    this.invalidate(
      'maxRentalDays',
      'Maximum rental duration must be greater than or equal to minimum rental duration'
    );
  }

  const offersSale = this.listingType === 'SALE' || this.listingType === 'SALE_AND_RENT';
  const offersRent = this.listingType === 'RENT' || this.listingType === 'SALE_AND_RENT';

  if (offersRent) {
    const perDay = this.pricing?.perDayPaise;
    if (!Number.isInteger(perDay) || perDay < 1) {
      this.invalidate('pricing.perDayPaise', 'Daily rental price in paise is required for rental listings');
    }
  }

  if (offersSale) {
    if (!Number.isInteger(this.salePricePaise) || this.salePricePaise < 1) {
      this.invalidate('salePricePaise', 'Sale price in paise is required for sale listings');
    }
    if (this.sellerType === 'COLLEGE' && this.condition !== 'NEW') {
      this.invalidate('condition', 'Official College Store sale products must have NEW condition');
    }
    if (this.sellerType === 'STUDENT' && this.condition === 'NEW') {
      this.invalidate(
        'condition',
        'Student second-hand sale listings must specify a used condition (LIKE_NEW, GOOD, or FAIR)'
      );
    }
  }

  if (
    Number.isInteger(this.stockQuantity) &&
    Number.isInteger(this.availableQuantity) &&
    this.availableQuantity > this.stockQuantity
  ) {
    this.invalidate('availableQuantity', 'Available quantity cannot exceed total stock quantity');
  }

  if (
    Number.isInteger(this.stockQuantity) &&
    Number.isInteger(this.availableQuantity) &&
    Number.isInteger(this.reservedQuantity) &&
    this.availableQuantity + this.reservedQuantity > this.stockQuantity
  ) {
    this.invalidate(
      'reservedQuantity',
      'Available plus reserved stock cannot exceed total stock quantity'
    );
  }
});

rentalItemSchema.index({ collegeId: 1, status: 1, createdAt: -1 });
rentalItemSchema.index({ collegeId: 1, status: 1, category: 1, 'pricing.perDayPaise': 1 });
rentalItemSchema.index({ collegeId: 1, status: 1, condition: 1 });
rentalItemSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
rentalItemSchema.index({ collegeId: 1, sellerType: 1, listingType: 1, status: 1, moderationStatus: 1, createdAt: -1 });
rentalItemSchema.index({ collegeId: 1, listingType: 1, status: 1, moderationStatus: 1, salePricePaise: 1 });
rentalItemSchema.index({ collegeId: 1, moderationStatus: 1, createdAt: -1 });
rentalItemSchema.index({ collegeId: 1, slug: 1 });

export function sanitizeRentalItem(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };

  const sellerType = obj.sellerType || 'STUDENT';
  const listingType = obj.listingType || 'RENT';

  const college =
    obj.collegeId && typeof obj.collegeId === 'object' && obj.collegeId.name
      ? {
          id: String(obj.collegeId._id),
          name: obj.collegeId.name,
          storeName: obj.collegeId.storeName || `${obj.collegeId.name} Official Store`,
        }
      : null;

  const storeIdentity =
    sellerType === 'COLLEGE'
      ? {
          isOfficialStore: true,
          storeName: college?.storeName || 'Official College Store',
          verifiedInstitution: true,
        }
      : null;

  const owner =
    sellerType === 'COLLEGE'
      ? {
          id: null,
          fullName: storeIdentity.storeName,
          profileImage: null,
          department: 'Official Institution Store',
          academicYear: null,
          isOfficialStore: true,
        }
      : obj.ownerId && typeof obj.ownerId === 'object' && obj.ownerId.fullName
        ? {
            id: String(obj.ownerId._id),
            fullName: obj.ownerId.fullName,
            profileImage: obj.ownerId.profileImage ?? null,
            department: obj.ownerId.department ?? null,
            academicYear: obj.ownerId.academicYear ?? null,
            isVerifiedStudent: obj.ownerId.verificationStatus === 'VERIFIED',
          }
        : null;

  const stockQuantity = Number.isInteger(obj.stockQuantity) ? obj.stockQuantity : 1;
  const availableQuantity = Number.isInteger(obj.availableQuantity) ? obj.availableQuantity : stockQuantity;
  const reservedQuantity = Number.isInteger(obj.reservedQuantity) ? obj.reservedQuantity : 0;
  const soldQuantity = Number.isInteger(obj.soldQuantity) ? obj.soldQuantity : 0;

  return {
    id: String(obj._id),
    ownerId:
      sellerType === 'COLLEGE'
        ? null
        : obj.ownerId?._id
          ? String(obj.ownerId._id)
          : String(obj.ownerId),
    sellerId:
      sellerType === 'COLLEGE'
        ? obj.collegeId?._id
          ? String(obj.collegeId._id)
          : obj.collegeId
            ? String(obj.collegeId)
            : null
        : obj.ownerId?._id
          ? String(obj.ownerId._id)
          : String(obj.ownerId),
    sellerType,
    listingType,
    storeIdentity,
    owner,
    collegeId: obj.collegeId?._id
      ? String(obj.collegeId._id)
      : obj.collegeId
        ? String(obj.collegeId)
        : null,
    college,
    title: obj.title,
    slug: obj.slug || '',
    description: obj.description,
    category: obj.category,
    subcategory: obj.subcategory || '',
    brand: obj.brand || '',
    condition: obj.condition,
    productCondition: obj.condition,
    images: (obj.images || []).map((img) => ({
      id: String(img._id),
      url: img.url,
      publicId: img.publicId,
      storageProvider: img.storageProvider,
      alt: img.alt || '',
    })),
    salePricePaise: obj.salePricePaise ?? null,
    pricing: {
      perDayPaise: obj.pricing?.perDayPaise ?? null,
      perWeekPaise: obj.pricing?.perWeekPaise ?? null,
    },
    depositPaise: obj.depositPaise ?? 0,
    stockQuantity,
    availableQuantity,
    reservedQuantity,
    soldQuantity,
    lowStockThreshold: obj.lowStockThreshold ?? 3,
    isOutOfStock:
      (listingType === 'SALE' || listingType === 'SALE_AND_RENT') && availableQuantity <= 0,
    isLowStock:
      sellerType === 'COLLEGE' &&
      availableQuantity > 0 &&
      availableQuantity <= (obj.lowStockThreshold ?? 3),
    ownershipDeclared: obj.ownershipDeclared !== false,
    moderationStatus: obj.moderationStatus || 'APPROVED',
    moderationReason: obj.moderationReason || '',
    moderatedAt: obj.moderatedAt ?? null,
    minRentalDays: obj.minRentalDays,
    maxRentalDays: obj.maxRentalDays,
    pickupLocation: obj.pickupLocation,
    pickupInstructions: obj.pickupInstructions || '',
    status: obj.status,
    listingStatus: obj.status,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const RentalItem = mongoose.model('RentalItem', rentalItemSchema);
