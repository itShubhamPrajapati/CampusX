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

export const RENTAL_CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'];

export const RENTAL_STATUSES = ['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED'];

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
        values: RENTAL_CATEGORIES,
        message: 'Invalid rental category',
      },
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
    pricing: {
      perDayPaise: {
        type: Number,
        required: [true, 'Daily rental price in paise is required'],
        min: [1, 'Daily rental price must be a positive integer in paise'],
        validate: integerValidator,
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
      min: [0, 'Security deposit cannot be negative'],
      validate: integerValidator,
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

rentalItemSchema.pre('validate', function validateDurationRange() {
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
});

rentalItemSchema.index({ collegeId: 1, status: 1, createdAt: -1 });
rentalItemSchema.index({ collegeId: 1, status: 1, category: 1, 'pricing.perDayPaise': 1 });
rentalItemSchema.index({ collegeId: 1, status: 1, condition: 1 });
rentalItemSchema.index({ ownerId: 1, status: 1, createdAt: -1 });

export function sanitizeRentalItem(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };

  const owner =
    obj.ownerId && typeof obj.ownerId === 'object' && obj.ownerId.fullName
      ? {
          id: String(obj.ownerId._id),
          fullName: obj.ownerId.fullName,
          profileImage: obj.ownerId.profileImage ?? null,
          department: obj.ownerId.department ?? null,
          academicYear: obj.ownerId.academicYear ?? null,
        }
      : null;

  const college =
    obj.collegeId && typeof obj.collegeId === 'object' && obj.collegeId.name
      ? {
          id: String(obj.collegeId._id),
          name: obj.collegeId.name,
        }
      : null;

  return {
    id: String(obj._id),
    ownerId: obj.ownerId?._id ? String(obj.ownerId._id) : String(obj.ownerId),
    owner,
    collegeId: obj.collegeId?._id
      ? String(obj.collegeId._id)
      : obj.collegeId
        ? String(obj.collegeId)
        : null,
    college,
    title: obj.title,
    description: obj.description,
    category: obj.category,
    brand: obj.brand || '',
    condition: obj.condition,
    images: (obj.images || []).map((img) => ({
      id: String(img._id),
      url: img.url,
      publicId: img.publicId,
      storageProvider: img.storageProvider,
      alt: img.alt || '',
    })),
    pricing: {
      perDayPaise: obj.pricing?.perDayPaise,
      perWeekPaise: obj.pricing?.perWeekPaise ?? null,
    },
    depositPaise: obj.depositPaise,
    minRentalDays: obj.minRentalDays,
    maxRentalDays: obj.maxRentalDays,
    pickupLocation: obj.pickupLocation,
    pickupInstructions: obj.pickupInstructions || '',
    status: obj.status,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const RentalItem = mongoose.model('RentalItem', rentalItemSchema);
