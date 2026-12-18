import mongoose from 'mongoose';

export const BOOKING_STATUSES = [
  'REQUESTED',
  'ACCEPTED',
  'PAYMENT_PENDING',
  'CONFIRMED',
  'ACTIVE',
  'RETURN_REQUESTED',
  'DISPUTED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
];

export const PRICING_METHODS = ['DAILY', 'WEEKLY', 'WEEKLY_PLUS_DAILY'];

const integerValidator = {
  validator: (value) => Number.isInteger(value),
  message: '{PATH} must be an integer value',
};

const statusHistorySchema = new mongoose.Schema(
  {
    fromStatus: {
      type: String,
      enum: [...BOOKING_STATUSES, null],
      default: null,
    },
    toStatus: {
      type: String,
      enum: BOOKING_STATUSES,
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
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
      required: true,
      default: Date.now,
    },
  },
  { _id: true }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingNumber: {
      type: String,
      required: true,
      unique: true,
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
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RentalItem',
      required: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sellerType: {
      type: String,
      enum: ['STUDENT', 'COLLEGE'],
      default: 'STUDENT',
      required: true,
    },
    renterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    collegeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      default: null,
    },
    startAt: {
      type: Date,
      required: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    startDate: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'startDate must be YYYY-MM-DD'],
    },
    endDate: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'endDate must be YYYY-MM-DD'],
    },
    timeZone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
    },
    rentalDays: {
      type: Number,
      required: true,
      min: 1,
      max: 30,
      validate: integerValidator,
    },
    priceSnapshot: {
      currency: {
        type: String,
        enum: ['INR'],
        default: 'INR',
      },
      perDayPaise: {
        type: Number,
        required: true,
        min: 1,
        validate: integerValidator,
      },
      perWeekPaise: {
        type: Number,
        default: null,
        validate: {
          validator: (v) => v === null || (Number.isInteger(v) && v >= 1),
          message: 'perWeekPaise must be null or positive integer',
        },
      },
      rentalTotalPaise: {
        type: Number,
        required: true,
        min: 1,
        validate: integerValidator,
      },
      depositPaise: {
        type: Number,
        required: true,
        min: 0,
        validate: integerValidator,
      },
      estimatedTotalPaise: {
        type: Number,
        required: true,
        min: 1,
        validate: integerValidator,
      },
      pricingMethod: {
        type: String,
        enum: PRICING_METHODS,
        required: true,
      },
    },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'REQUESTED',
      required: true,
    },
    requestedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    holdExpiresAt: {
      type: Date,
      default: null,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    activeAt: {
      type: Date,
      default: null,
    },
    returnRequestedAt: {
      type: Date,
      default: null,
    },
    disputedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ itemId: 1, status: 1, startAt: 1, endAt: 1 });
bookingSchema.index({ renterId: 1, createdAt: -1 });
bookingSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ collegeId: 1, createdAt: -1 });
bookingSchema.index({ status: 1, holdExpiresAt: 1 });
bookingSchema.index(
  { renterId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

export function sanitizeBooking(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };

  const item =
    obj.itemId && typeof obj.itemId === 'object' && obj.itemId.title
      ? {
          id: String(obj.itemId._id),
          title: obj.itemId.title,
          category: obj.itemId.category,
          condition: obj.itemId.condition,
          pickupLocation: obj.itemId.pickupLocation,
          status: obj.itemId.status,
          thumbnailUrl: obj.itemId.images?.[0]?.url || null,
        }
      : null;

  const sellerType = obj.sellerType || obj.itemId?.sellerType || 'STUDENT';
  const owner =
    sellerType === 'COLLEGE'
      ? {
          id: null,
          fullName: 'Official College Store',
          department: 'Official Institution Store',
          academicYear: null,
          profileImage: null,
          isOfficialStore: true,
        }
      : obj.ownerId && typeof obj.ownerId === 'object' && obj.ownerId.fullName
        ? {
            id: String(obj.ownerId._id),
            fullName: obj.ownerId.fullName,
            department: obj.ownerId.department ?? null,
            academicYear: obj.ownerId.academicYear ?? null,
            profileImage: obj.ownerId.profileImage ?? null,
          }
        : null;

  const renter =
    obj.renterId && typeof obj.renterId === 'object' && obj.renterId.fullName
      ? {
          id: String(obj.renterId._id),
          fullName: obj.renterId.fullName,
          department: obj.renterId.department ?? null,
          academicYear: obj.renterId.academicYear ?? null,
          profileImage: obj.renterId.profileImage ?? null,
        }
      : null;

  const history = Array.isArray(obj.statusHistory) ? obj.statusHistory.slice(-25) : [];

  return {
    id: String(obj._id),
    bookingNumber: obj.bookingNumber,
    itemId: obj.itemId?._id ? String(obj.itemId._id) : String(obj.itemId),
    item,
    sellerType,
    ownerId:
      sellerType === 'COLLEGE'
        ? null
        : obj.ownerId?._id
          ? String(obj.ownerId._id)
          : String(obj.ownerId),
    owner,
    renterId: obj.renterId?._id ? String(obj.renterId._id) : String(obj.renterId),
    renter,
    collegeId: obj.collegeId ? String(obj.collegeId._id || obj.collegeId) : null,
    startAt: obj.startAt,
    endAt: obj.endAt,
    startDate: obj.startDate,
    endDate: obj.endDate,
    timeZone: obj.timeZone,
    rentalDays: obj.rentalDays,
    priceSnapshot: {
      currency: obj.priceSnapshot?.currency || 'INR',
      perDayPaise: obj.priceSnapshot?.perDayPaise,
      perWeekPaise: obj.priceSnapshot?.perWeekPaise ?? null,
      rentalTotalPaise: obj.priceSnapshot?.rentalTotalPaise,
      depositPaise: obj.priceSnapshot?.depositPaise,
      estimatedTotalPaise: obj.priceSnapshot?.estimatedTotalPaise,
      pricingMethod: obj.priceSnapshot?.pricingMethod,
    },
    status: obj.status,
    requestedAt: obj.requestedAt,
    acceptedAt: obj.acceptedAt ?? null,
    rejectedAt: obj.rejectedAt ?? null,
    cancelledAt: obj.cancelledAt ?? null,
    holdExpiresAt: obj.holdExpiresAt ?? null,
    confirmedAt: obj.confirmedAt ?? null,
    activeAt: obj.activeAt ?? null,
    returnRequestedAt: obj.returnRequestedAt ?? null,
    disputedAt: obj.disputedAt ?? null,
    completedAt: obj.completedAt ?? null,
    rejectionReason: obj.rejectionReason ?? null,
    cancellationReason: obj.cancellationReason ?? null,
    statusHistory: history.map((entry) => ({
      id: entry._id ? String(entry._id) : undefined,
      fromStatus: entry.fromStatus ?? null,
      toStatus: entry.toStatus,
      actorId: entry.actorId ? String(entry.actorId) : null,
      reason: entry.reason || '',
      changedAt: entry.changedAt,
    })),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const Booking = mongoose.model('Booking', bookingSchema);
