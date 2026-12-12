import mongoose from 'mongoose';

const { Schema } = mongoose;

export const DISPUTE_REASON_CATEGORIES = [
  'DAMAGE_TO_ITEM',
  'MISSING_ACCESSORIES',
  'LATE_RETURN',
  'NOT_AS_DESCRIBED',
  'NO_SHOW',
  'OTHER',
];

export const DISPUTE_STATUSES = ['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED'];
export const DISPUTE_RESOLUTIONS = ['FULL_REFUND', 'PARTIAL_REFUND', 'NO_REFUND'];

function isNonNegativeSafeInteger(value) {
  return value === null || value === undefined || (Number.isSafeInteger(value) && value >= 0);
}

const disputeEvidenceSchema = new Schema(
  {
    evidenceId: {
      type: String,
      required: true,
      trim: true,
    },
    storageProvider: {
      type: String,
      enum: ['local', 'cloudinary', 's3'],
      required: true,
    },
    storageKey: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    uploadedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { _id: false }
);

const disputeResponseSchema = new Schema(
  {
    responderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    responderRole: {
      type: String,
      enum: ['OWNER', 'RENTER'],
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 2000,
    },
    evidence: {
      type: [disputeEvidenceSchema],
      default: [],
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { _id: true }
);

const disputeSchema = new Schema(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
    },
    depositHoldId: {
      type: Schema.Types.ObjectId,
      ref: 'DepositHold',
      required: true,
    },
    itemId: {
      type: Schema.Types.ObjectId,
      ref: 'RentalItem',
      required: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    renterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    raisedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    raisedByRole: {
      type: String,
      enum: ['OWNER', 'RENTER'],
      required: true,
    },
    reasonCategory: {
      type: String,
      enum: DISPUTE_REASON_CATEGORIES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 4,
      maxlength: 140,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 2000,
    },
    requestedDeductionPaise: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: (v) => Number.isSafeInteger(v) && v >= 0,
        message: 'requestedDeductionPaise must be a non-negative integer',
      },
    },
    evidence: {
      type: [disputeEvidenceSchema],
      default: [],
    },
    responses: {
      type: [disputeResponseSchema],
      default: [],
    },
    status: {
      type: String,
      enum: DISPUTE_STATUSES,
      default: 'OPEN',
      required: true,
    },
    reviewedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    resolution: {
      type: String,
      enum: [...DISPUTE_RESOLUTIONS, null],
      default: null,
    },
    refundAmountPaise: {
      type: Number,
      default: null,
      validate: {
        validator: isNonNegativeSafeInteger,
        message: 'refundAmountPaise must be a non-negative integer',
      },
    },
    forfeitedAmountPaise: {
      type: Number,
      default: null,
      validate: {
        validator: isNonNegativeSafeInteger,
        message: 'forfeitedAmountPaise must be a non-negative integer',
      },
    },
    resolutionNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    resolvedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

disputeSchema.index({ bookingId: 1 }, { unique: true });
disputeSchema.index({ collegeId: 1, status: 1, createdAt: -1 });
disputeSchema.index({ renterId: 1, createdAt: -1 });
disputeSchema.index({ ownerId: 1, createdAt: -1 });

export function sanitizeDisputeEvidence(disputeId, item) {
  return {
    evidenceId: item.evidenceId,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    uploadedById: item.uploadedById ? item.uploadedById.toString() : null,
    uploadedAt: item.uploadedAt,
    url: `/api/v1/disputes/${disputeId}/evidence/${item.evidenceId}`,
  };
}

export function sanitizeDispute(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const disputeId = obj._id.toString();

  const formatRef = (val) => {
    if (!val) return null;
    if (typeof val === 'object' && val._id) {
      return {
        ...val,
        id: val._id.toString(),
      };
    }
    return val.toString();
  };

  return {
    id: disputeId,
    bookingId: formatRef(obj.bookingId),
    depositHoldId: formatRef(obj.depositHoldId),
    itemId: formatRef(obj.itemId),
    collegeId: formatRef(obj.collegeId),
    renterId: formatRef(obj.renterId),
    ownerId: formatRef(obj.ownerId),
    raisedById: formatRef(obj.raisedById),
    raisedByRole: obj.raisedByRole,
    reasonCategory: obj.reasonCategory,
    title: obj.title,
    description: obj.description,
    requestedDeductionPaise: obj.requestedDeductionPaise,
    evidence: Array.isArray(obj.evidence)
      ? obj.evidence.map((ev) => sanitizeDisputeEvidence(disputeId, ev))
      : [],
    responses: Array.isArray(obj.responses)
      ? obj.responses.map((resp) => ({
          id: resp._id?.toString(),
          responderId: formatRef(resp.responderId),
          responderRole: resp.responderRole,
          message: resp.message,
          evidence: Array.isArray(resp.evidence)
            ? resp.evidence.map((ev) => sanitizeDisputeEvidence(disputeId, ev))
            : [],
          createdAt: resp.createdAt,
        }))
      : [],
    status: obj.status,
    reviewedById: formatRef(obj.reviewedById),
    reviewedAt: obj.reviewedAt ?? null,
    resolution: obj.resolution ?? null,
    refundAmountPaise: obj.refundAmountPaise ?? null,
    forfeitedAmountPaise: obj.forfeitedAmountPaise ?? null,
    resolutionNote: obj.resolutionNote || '',
    resolvedById: formatRef(obj.resolvedById),
    resolvedAt: obj.resolvedAt ?? null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const Dispute = mongoose.model('Dispute', disputeSchema);
