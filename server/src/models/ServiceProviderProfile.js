import mongoose from 'mongoose';

const { Schema } = mongoose;

export const PROFILE_STORAGE_PROVIDERS = ['local', 'cloudinary'];

const portfolioItemSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: [2, 'Portfolio item title must be at least 2 characters'],
      maxlength: [80, 'Portfolio item title must not exceed 80 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'Portfolio description must not exceed 300 characters'],
      default: '',
    },
    imageUrl: {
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
      enum: PROFILE_STORAGE_PROVIDERS,
      default: 'local',
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { _id: true }
);

const serviceProviderProfileSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    headline: {
      type: String,
      required: [true, 'Headline is required'],
      trim: true,
      minlength: [5, 'Headline must be at least 5 characters'],
      maxlength: [100, 'Headline must not exceed 100 characters'],
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [1000, 'Bio must not exceed 1000 characters'],
      default: '',
    },
    skills: {
      type: [
        {
          type: String,
          trim: true,
          minlength: [1, 'Skill cannot be empty'],
          maxlength: [40, 'Each skill must not exceed 40 characters'],
        },
      ],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 10,
        message: 'You can list at most 10 skills',
      },
    },
    portfolio: {
      type: [portfolioItemSchema],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 8,
        message: 'You can showcase at most 8 portfolio items',
      },
    },
    isAvailable: {
      type: Boolean,
      default: true,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

serviceProviderProfileSchema.index({ userId: 1 }, { unique: true });
serviceProviderProfileSchema.index({ collegeId: 1, isAvailable: 1, updatedAt: -1 });

export function sanitizeServiceProviderProfile(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;

  const isPopulatedUser = obj.userId && typeof obj.userId === 'object' && obj.userId._id;

  return {
    id: obj._id.toString(),
    userId: isPopulatedUser ? obj.userId._id.toString() : obj.userId.toString(),
    provider: isPopulatedUser
      ? {
          id: obj.userId._id.toString(),
          fullName: obj.userId.fullName,
          department: obj.userId.department || '',
          academicYear: obj.userId.academicYear || '',
          profileImage: obj.userId.profileImage || '',
        }
      : null,
    collegeId: obj.collegeId?.toString(),
    headline: obj.headline,
    bio: obj.bio || '',
    skills: Array.isArray(obj.skills) ? obj.skills : [],
    portfolio: Array.isArray(obj.portfolio)
      ? obj.portfolio.map((entry) => ({
          id: entry._id?.toString(),
          title: entry.title,
          description: entry.description || '',
          imageUrl: entry.imageUrl,
          createdAt: entry.createdAt,
        }))
      : [],
    isAvailable: Boolean(obj.isAvailable),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const ServiceProviderProfile = mongoose.model(
  'ServiceProviderProfile',
  serviceProviderProfileSchema
);
