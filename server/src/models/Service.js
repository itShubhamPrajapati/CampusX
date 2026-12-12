import mongoose from 'mongoose';
import { SERVICE_CATEGORIES } from '../modules/services/serviceCategories.js';

const { Schema } = mongoose;

export const SERVICE_STATUSES = ['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED'];
export const SERVICE_STORAGE_PROVIDERS = ['local', 'cloudinary'];

function isPositiveSafeInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

const serviceImageSchema = new Schema(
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
      enum: SERVICE_STORAGE_PROVIDERS,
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

const serviceSchema = new Schema(
  {
    providerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Service provider is required'],
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: [true, 'College is required'],
    },
    title: {
      type: String,
      required: [true, 'Service title is required'],
      trim: true,
      minlength: [5, 'Service title must be at least 5 characters'],
      maxlength: [100, 'Service title must not exceed 100 characters'],
    },
    slug: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Service description is required'],
      trim: true,
      minlength: [30, 'Service description must be at least 30 characters'],
      maxlength: [3000, 'Service description must not exceed 3000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: SERVICE_CATEGORIES,
        message: 'Invalid service category',
      },
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          minlength: 1,
          maxlength: [30, 'Each tag must not exceed 30 characters'],
        },
      ],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 10,
        message: 'A service can have at most 10 tags',
      },
    },
    thumbnail: {
      url: { type: String, trim: true, default: '' },
      publicId: { type: String, trim: true, default: '' },
      storageProvider: {
        type: String,
        enum: [...SERVICE_STORAGE_PROVIDERS, ''],
        default: '',
      },
    },
    galleryImages: {
      type: [serviceImageSchema],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 5,
        message: 'You can upload at most 5 service images',
      },
    },
    pricing: {
      fixedPricePaise: {
        type: Number,
        required: [true, 'Fixed service price is required'],
        validate: {
          validator: (val) => isPositiveSafeInteger(val) && val <= 5000000,
          message: 'Service price must be a positive integer paise amount up to 5000000',
        },
      },
    },
    deliveryDays: {
      type: Number,
      required: [true, 'Delivery time in days is required'],
      min: [1, 'Delivery time must be at least 1 day'],
      max: [30, 'Delivery time cannot exceed 30 days'],
      validate: {
        validator: Number.isInteger,
        message: 'Delivery days must be an integer',
      },
    },
    revisionsAllowed: {
      type: Number,
      required: [true, 'Revisions allowance is required'],
      default: 1,
      min: [0, 'Revisions allowed cannot be negative'],
      max: [5, 'Revisions allowed cannot exceed 5'],
      validate: {
        validator: Number.isInteger,
        message: 'Revisions allowed must be an integer',
      },
    },
    requirementsPrompt: {
      type: String,
      trim: true,
      maxlength: [1000, 'Requirements prompt must not exceed 1000 characters'],
      default: '',
    },
    policyAccepted: {
      type: Boolean,
      required: [true, 'CampusX academic integrity policy acknowledgment is required'],
      validate: {
        validator: (v) => v === true,
        message: 'You must accept the CampusX legitimate service policy',
      },
    },
    status: {
      type: String,
      enum: SERVICE_STATUSES,
      default: 'DRAFT',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

serviceSchema.index({ providerId: 1, createdAt: -1 });
serviceSchema.index({ collegeId: 1, status: 1, createdAt: -1 });
serviceSchema.index({ collegeId: 1, status: 1, category: 1 });
serviceSchema.index({ collegeId: 1, status: 1, 'pricing.fixedPricePaise': 1 });
serviceSchema.index({ slug: 1 }, { unique: true });
serviceSchema.index({ title: 'text', description: 'text', tags: 'text' });

export function sanitizeService(doc, { providerProfile = null, incomingOrderCount = null } = {}) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const isPopulatedProvider = obj.providerId && typeof obj.providerId === 'object' && obj.providerId._id;

  return {
    id: obj._id.toString(),
    providerId: isPopulatedProvider ? obj.providerId._id.toString() : obj.providerId.toString(),
    provider: isPopulatedProvider
      ? {
          id: obj.providerId._id.toString(),
          fullName: obj.providerId.fullName,
          department: obj.providerId.department || '',
          academicYear: obj.providerId.academicYear || '',
          profileImage: obj.providerId.profileImage || '',
        }
      : null,
    providerProfile: providerProfile || null,
    collegeId: obj.collegeId?.toString(),
    title: obj.title,
    slug: obj.slug,
    description: obj.description,
    category: obj.category,
    tags: Array.isArray(obj.tags) ? obj.tags : [],
    thumbnail: obj.thumbnail?.url
      ? {
          url: obj.thumbnail.url,
          storageProvider: obj.thumbnail.storageProvider || 'local',
        }
      : null,
    thumbnailUrl: obj.thumbnail?.url || obj.galleryImages?.[0]?.url || '',
    galleryImages: Array.isArray(obj.galleryImages)
      ? obj.galleryImages.map((img) => ({
          id: img._id?.toString(),
          url: img.url,
          alt: img.alt || obj.title,
        }))
      : [],
    pricing: {
      currency: 'INR',
      fixedPricePaise: obj.pricing?.fixedPricePaise,
    },
    deliveryDays: obj.deliveryDays,
    revisionsAllowed: obj.revisionsAllowed,
    requirementsPrompt: obj.requirementsPrompt || '',
    policyAccepted: Boolean(obj.policyAccepted),
    status: obj.status,
    ...(incomingOrderCount !== null ? { incomingOrderCount } : {}),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const Service = mongoose.model('Service', serviceSchema);
