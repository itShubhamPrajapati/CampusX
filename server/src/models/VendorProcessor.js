import mongoose from 'mongoose';

const vendorProcessorSchema = new mongoose.Schema(
  {
    vendorKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    dataCategoriesShared: {
      type: [String],
      default: [],
    },
    purposes: {
      type: [String],
      default: [],
    },
    accessLevel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    reviewStatus: {
      type: String,
      enum: ['VERIFIED', 'PENDING_LEGAL_REVIEW', 'RESTRICTED'],
      default: 'PENDING_LEGAL_REVIEW',
    },
    dpaStatus: {
      type: String,
      enum: ['SIGNED', 'STANDARD_TERMS_UNREVIEWED', 'NOT_APPLICABLE', 'PENDING'],
      default: 'PENDING',
    },
    retentionResponsibility: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    deletionSlaDays: {
      type: Number,
      default: 30,
      min: 0,
      max: 3650,
    },
    incidentContact: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    hostingRegion: {
      type: String,
      default: 'Unverified / Configuration-dependent',
      trim: true,
      maxlength: 160,
    },
    crossBorderNotes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 600,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastReviewedAt: {
      type: Date,
      default: null,
    },
    updatedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

export function sanitizeVendorProcessor(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    vendorKey: obj.vendorKey,
    name: obj.name,
    category: obj.category,
    dataCategoriesShared: Array.isArray(obj.dataCategoriesShared) ? obj.dataCategoriesShared : [],
    purposes: Array.isArray(obj.purposes) ? obj.purposes : [],
    accessLevel: obj.accessLevel,
    reviewStatus: obj.reviewStatus,
    dpaStatus: obj.dpaStatus,
    retentionResponsibility: obj.retentionResponsibility,
    deletionSlaDays: obj.deletionSlaDays,
    incidentContact: obj.incidentContact,
    hostingRegion: obj.hostingRegion,
    crossBorderNotes: obj.crossBorderNotes || '',
    isActive: Boolean(obj.isActive),
    lastReviewedAt: obj.lastReviewedAt ?? null,
    updatedAt: obj.updatedAt,
  };
}

export const VendorProcessor = mongoose.model('VendorProcessor', vendorProcessorSchema);
