import mongoose from 'mongoose';

const noticeSectionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    dataCategories: { type: [String], default: [] },
    processingPurposes: { type: [String], default: [] },
    servicesEnabled: { type: [String], default: [] },
    legalBasis: { type: String, required: true, trim: true },
    recipientsAndProcessors: { type: [String], default: [] },
    retentionSummary: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const noticePurposeSchema = new mongoose.Schema(
  {
    purposeKey: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    servicesEnabled: { type: [String], default: [] },
    dataCategories: { type: [String], default: [] },
    legalBasis: { type: String, required: true, trim: true },
    requiredForCoreService: { type: Boolean, default: false },
    withdrawable: { type: Boolean, default: true },
    withdrawalImpact: { type: String, default: '', trim: true },
    defaultSelected: { type: Boolean, default: false },
    reconsentOnMaterialChange: { type: Boolean, default: true },
  },
  { _id: false }
);

const privacyNoticeSchema = new mongoose.Schema(
  {
    version: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    effectiveFrom: {
      type: Date,
      required: true,
      default: Date.now,
    },
    isCurrent: {
      type: Boolean,
      default: false,
      index: true,
    },
    materialChangeRequiredReconsent: {
      type: Boolean,
      default: false,
    },
    languageCode: {
      type: String,
      default: 'en',
      trim: true,
    },
    dataFiduciaryContact: {
      name: { type: String, required: true, trim: true },
      email: { type: String, required: true, trim: true },
      role: { type: String, required: true, trim: true },
    },
    dpbiComplaintInfo: {
      type: String,
      required: true,
      trim: true,
    },
    sections: {
      type: [noticeSectionSchema],
      default: [],
    },
    purposes: {
      type: [noticePurposeSchema],
      default: [],
    },
    publishedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    publishedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

privacyNoticeSchema.index({ effectiveFrom: -1, createdAt: -1 });

export function sanitizePrivacyNotice(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    version: obj.version,
    title: obj.title,
    summary: obj.summary,
    effectiveFrom: obj.effectiveFrom,
    isCurrent: Boolean(obj.isCurrent),
    materialChangeRequiredReconsent: Boolean(obj.materialChangeRequiredReconsent),
    languageCode: obj.languageCode || 'en',
    dataFiduciaryContact: obj.dataFiduciaryContact || null,
    dpbiComplaintInfo: obj.dpbiComplaintInfo,
    sections: Array.isArray(obj.sections) ? obj.sections : [],
    purposes: Array.isArray(obj.purposes) ? obj.purposes : [],
    publishedAt: obj.publishedAt || obj.createdAt,
    createdAt: obj.createdAt,
  };
}

export const PrivacyNotice = mongoose.model('PrivacyNotice', privacyNoticeSchema);
