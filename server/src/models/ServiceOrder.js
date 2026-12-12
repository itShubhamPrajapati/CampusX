import mongoose from 'mongoose';

const { Schema } = mongoose;

export const SERVICE_ORDER_STATUSES = [
  'REQUESTED',
  'ACCEPTED',
  'PAYMENT_PENDING',
  'IN_PROGRESS',
  'SUBMITTED',
  'REVISION_REQUESTED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
];

function isNonNegativeSafeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

const privateOrderFileSchema = new Schema(
  {
    fileId: {
      type: String,
      required: true,
      trim: true,
    },
    storageProvider: {
      type: String,
      enum: ['local', 'cloudinary', 's3'],
      default: 'local',
      required: true,
    },
    storageKey: {
      type: String,
      required: true,
      trim: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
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
      default: null,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { _id: false }
);

const deliveryEntrySchema = new Schema(
  {
    submissionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 2000,
    },
    files: {
      type: [privateOrderFileSchema],
      default: [],
    },
    submittedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { _id: true }
);

const revisionEntrySchema = new Schema(
  {
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 1500,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { _id: true }
);

const orderStatusHistorySchema = new Schema(
  {
    fromStatus: {
      type: String,
      enum: [...SERVICE_ORDER_STATUSES, null],
      default: null,
    },
    toStatus: {
      type: String,
      enum: SERVICE_ORDER_STATUSES,
      required: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    changedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { _id: true }
);

const serviceOrderSchema = new Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: null,
    },
    requestFingerprint: {
      type: String,
      required: true,
      trim: true,
    },
    serviceId: {
      type: Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    buyerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    providerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    serviceTitleSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    serviceCategorySnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    deliveryDaysSnapshot: {
      type: Number,
      required: true,
      min: 1,
      max: 30,
    },
    revisionsAllowedSnapshot: {
      type: Number,
      required: true,
      min: 0,
      max: 5,
    },
    timeZone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
    },
    requirements: {
      description: {
        type: String,
        required: [true, 'Order requirements description is required'],
        trim: true,
        minlength: [10, 'Requirements description must be at least 10 characters'],
        maxlength: [2500, 'Requirements description must not exceed 2500 characters'],
      },
      referenceFiles: {
        type: [privateOrderFileSchema],
        default: [],
      },
    },
    priceSnapshot: {
      currency: {
        type: String,
        default: 'INR',
        immutable: true,
        required: true,
      },
      servicePricePaise: {
        type: Number,
        required: true,
        immutable: true,
        validate: {
          validator: isNonNegativeSafeInteger,
          message: 'servicePricePaise must be a non-negative integer',
        },
      },
      additionalFeesPaise: {
        type: Number,
        required: true,
        default: 0,
        immutable: true,
        validate: {
          validator: isNonNegativeSafeInteger,
          message: 'additionalFeesPaise must be a non-negative integer',
        },
      },
      totalPaise: {
        type: Number,
        required: true,
        immutable: true,
        validate: {
          validator: isNonNegativeSafeInteger,
          message: 'totalPaise must be a non-negative integer',
        },
      },
    },
    status: {
      type: String,
      enum: SERVICE_ORDER_STATUSES,
      default: 'REQUESTED',
      required: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    paymentStartedAt: {
      type: Date,
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    expectedDeliveryAt: {
      type: Date,
      default: null,
    },
    revisionCount: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    deliveryHistory: {
      type: [deliveryEntrySchema],
      default: [],
    },
    lastSubmittedAt: {
      type: Date,
      default: null,
    },
    revisionHistory: {
      type: [revisionEntrySchema],
      default: [],
    },
    completedAt: {
      type: Date,
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    holdExpiresAt: {
      type: Date,
      default: null,
    },
    statusHistory: {
      type: [orderStatusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

serviceOrderSchema.index({ orderNumber: 1 }, { unique: true });
serviceOrderSchema.index(
  { buyerId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: 'string', $gt: '' },
    },
  }
);
serviceOrderSchema.index({ serviceId: 1, createdAt: -1 });
serviceOrderSchema.index({ buyerId: 1, status: 1, createdAt: -1 });
serviceOrderSchema.index({ providerId: 1, status: 1, createdAt: -1 });
serviceOrderSchema.index({ collegeId: 1, createdAt: -1 });
serviceOrderSchema.index({ status: 1, holdExpiresAt: 1 });

function sanitizeOrderFile(orderId, file) {
  return {
    fileId: file.fileId,
    originalName: file.originalName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    uploadedAt: file.uploadedAt,
    downloadUrl: `/api/v1/service-orders/${orderId}/files/${file.fileId}`,
  };
}

export function sanitizeServiceOrder(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const orderId = obj._id.toString();

  const isPopulatedService = obj.serviceId && typeof obj.serviceId === 'object' && obj.serviceId._id;
  const isPopulatedBuyer = obj.buyerId && typeof obj.buyerId === 'object' && obj.buyerId._id;
  const isPopulatedProvider =
    obj.providerId && typeof obj.providerId === 'object' && obj.providerId._id;

  return {
    id: orderId,
    orderNumber: obj.orderNumber,
    serviceId: isPopulatedService ? obj.serviceId._id.toString() : obj.serviceId.toString(),
    service: isPopulatedService
      ? {
          id: obj.serviceId._id.toString(),
          title: obj.serviceId.title,
          category: obj.serviceId.category,
          thumbnailUrl: obj.serviceId.thumbnail?.url || obj.serviceId.galleryImages?.[0]?.url || '',
          status: obj.serviceId.status,
        }
      : {
          id: obj.serviceId?.toString(),
          title: obj.serviceTitleSnapshot,
          category: obj.serviceCategorySnapshot,
        },
    buyerId: isPopulatedBuyer ? obj.buyerId._id.toString() : obj.buyerId.toString(),
    buyer: isPopulatedBuyer
      ? {
          id: obj.buyerId._id.toString(),
          fullName: obj.buyerId.fullName,
          department: obj.buyerId.department || '',
          academicYear: obj.buyerId.academicYear || '',
          profileImage: obj.buyerId.profileImage || '',
        }
      : null,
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
    collegeId: obj.collegeId?.toString(),
    serviceTitleSnapshot: obj.serviceTitleSnapshot,
    serviceCategorySnapshot: obj.serviceCategorySnapshot,
    deliveryDaysSnapshot: obj.deliveryDaysSnapshot,
    revisionsAllowedSnapshot: obj.revisionsAllowedSnapshot,
    timeZone: obj.timeZone,
    requirements: {
      description: obj.requirements?.description || '',
      referenceFiles: Array.isArray(obj.requirements?.referenceFiles)
        ? obj.requirements.referenceFiles.map((f) => sanitizeOrderFile(orderId, f))
        : [],
    },
    priceSnapshot: {
      currency: obj.priceSnapshot?.currency || 'INR',
      servicePricePaise: obj.priceSnapshot?.servicePricePaise ?? 0,
      additionalFeesPaise: obj.priceSnapshot?.additionalFeesPaise ?? 0,
      totalPaise: obj.priceSnapshot?.totalPaise ?? 0,
    },
    status: obj.status,
    requestedAt: obj.requestedAt ?? null,
    acceptedAt: obj.acceptedAt ?? null,
    paymentStartedAt: obj.paymentStartedAt ?? null,
    paidAt: obj.paidAt ?? null,
    startedAt: obj.startedAt ?? null,
    expectedDeliveryAt: obj.expectedDeliveryAt ?? null,
    revisionCount: obj.revisionCount ?? 0,
    revisionsRemaining: Math.max(
      0,
      (obj.revisionsAllowedSnapshot ?? 0) - (obj.revisionCount ?? 0)
    ),
    deliveryHistory: Array.isArray(obj.deliveryHistory)
      ? obj.deliveryHistory.map((d) => ({
          id: d._id?.toString(),
          submissionNumber: d.submissionNumber,
          message: d.message,
          files: Array.isArray(d.files) ? d.files.map((f) => sanitizeOrderFile(orderId, f)) : [],
          submittedAt: d.submittedAt,
        }))
      : [],
    lastSubmittedAt: obj.lastSubmittedAt ?? null,
    revisionHistory: Array.isArray(obj.revisionHistory)
      ? obj.revisionHistory.map((r) => ({
          id: r._id?.toString(),
          requestedBy: r.requestedBy?.toString(),
          reason: r.reason,
          createdAt: r.createdAt,
        }))
      : [],
    completedAt: obj.completedAt ?? null,
    rejectedAt: obj.rejectedAt ?? null,
    rejectionReason: obj.rejectionReason || '',
    cancelledAt: obj.cancelledAt ?? null,
    cancellationReason: obj.cancellationReason || '',
    holdExpiresAt: obj.holdExpiresAt ?? null,
    statusHistory: Array.isArray(obj.statusHistory)
      ? obj.statusHistory.map((h) => ({
          id: h._id?.toString(),
          fromStatus: h.fromStatus ?? null,
          toStatus: h.toStatus,
          actorId: h.actorId ? h.actorId.toString() : null,
          reason: h.reason || '',
          changedAt: h.changedAt,
        }))
      : [],
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const ServiceOrder = mongoose.model('ServiceOrder', serviceOrderSchema);
