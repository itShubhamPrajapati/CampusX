import mongoose from 'mongoose';

const { Schema } = mongoose;

export const REVIEW_TARGET_TYPES = ['RENTAL_BOOKING', 'SERVICE_ORDER', 'PURCHASE_ORDER'];

const reviewSchema = new Schema(
  {
    reviewerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    revieweeId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    targetType: {
      type: String,
      enum: REVIEW_TARGET_TYPES,
      required: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
    serviceOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'ServiceOrder',
      default: null,
    },
    purchaseOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      default: null,
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
      validate: {
        validator: Number.isInteger,
        message: 'Rating must be an integer between 1 and 5',
      },
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [500, 'Comment must not exceed 500 characters'],
      default: '',
    },
    isHidden: {
      type: Boolean,
      default: false,
      required: true,
    },
    hiddenAt: {
      type: Date,
      default: null,
    },
    hiddenById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    hiddenReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    editedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

reviewSchema.pre('validate', function validateReviewTargets() {
  if (this.reviewerId && this.revieweeId && this.reviewerId.toString() === this.revieweeId.toString()) {
    throw new Error('Users cannot review themselves.');
  }

  if (this.targetType === 'RENTAL_BOOKING') {
    if (!this.bookingId || this.serviceOrderId || this.purchaseOrderId) {
      throw new Error('RENTAL_BOOKING review requires bookingId and must omit serviceOrderId/purchaseOrderId.');
    }
  } else if (this.targetType === 'SERVICE_ORDER') {
    if (!this.serviceOrderId || this.bookingId || this.purchaseOrderId) {
      throw new Error('SERVICE_ORDER review requires serviceOrderId and must omit bookingId/purchaseOrderId.');
    }
  } else if (this.targetType === 'PURCHASE_ORDER') {
    if (!this.purchaseOrderId || this.bookingId || this.serviceOrderId) {
      throw new Error('PURCHASE_ORDER review requires purchaseOrderId and must omit bookingId/serviceOrderId.');
    }
  }
});

reviewSchema.index({ reviewerId: 1, createdAt: -1 });
reviewSchema.index({ revieweeId: 1, isHidden: 1, createdAt: -1 });
reviewSchema.index({ collegeId: 1, createdAt: -1 });
reviewSchema.index(
  { bookingId: 1, reviewerId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      bookingId: { $type: 'objectId' },
    },
  }
);
reviewSchema.index(
  { serviceOrderId: 1, reviewerId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      serviceOrderId: { $type: 'objectId' },
    },
  }
);
reviewSchema.index(
  { purchaseOrderId: 1, reviewerId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      purchaseOrderId: { $type: 'objectId' },
    },
  }
);

export function sanitizeReview(doc, { includeModeration = false } = {}) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;

  const formatUser = (u) => {
    if (!u) return null;
    if (typeof u === 'object' && u._id) {
      return {
        id: u._id.toString(),
        fullName: u.fullName,
        department: u.department || '',
        academicYear: u.academicYear || '',
        profileImage: u.profileImage || '',
      };
    }
    return u.toString();
  };

  const reviewerObj = formatUser(obj.reviewerId);
  const revieweeObj = formatUser(obj.revieweeId);

  return {
    id: obj._id.toString(),
    reviewerId:
      reviewerObj && typeof reviewerObj === 'object' ? reviewerObj.id : reviewerObj,
    reviewer: reviewerObj && typeof reviewerObj === 'object' ? reviewerObj : null,
    revieweeId:
      revieweeObj && typeof revieweeObj === 'object' ? revieweeObj.id : revieweeObj,
    reviewee: revieweeObj && typeof revieweeObj === 'object' ? revieweeObj : null,
    collegeId: obj.collegeId?.toString(),
    targetType: obj.targetType,
    bookingId: obj.bookingId?._id ? obj.bookingId._id.toString() : obj.bookingId?.toString() || null,
    serviceOrderId: obj.serviceOrderId?._id
      ? obj.serviceOrderId._id.toString()
      : obj.serviceOrderId?.toString() || null,
    purchaseOrderId: obj.purchaseOrderId?._id
      ? obj.purchaseOrderId._id.toString()
      : obj.purchaseOrderId?.toString() || null,
    rating: obj.rating,
    comment: obj.comment || '',
    editedAt: obj.editedAt ?? null,
    ...(includeModeration
      ? {
          isHidden: Boolean(obj.isHidden),
          hiddenAt: obj.hiddenAt ?? null,
          hiddenReason: obj.hiddenReason || '',
        }
      : {}),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const Review = mongoose.model('Review', reviewSchema);
