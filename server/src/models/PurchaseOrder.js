import mongoose from 'mongoose';

const { Schema } = mongoose;

export const PURCHASE_ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'COMPLETED',
  'CANCELLED',
  'REFUND_PENDING',
  'REFUNDED',
  'DISPUTED',
];

export const OPEN_PURCHASE_ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'REFUND_PENDING',
  'DISPUTED',
];

export const PURCHASE_PAYMENT_STATUSES = [
  'PENDING',
  'PAID',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
  'REFUND_PENDING',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
];

export const PURCHASE_FULFILLMENT_METHODS = ['CAMPUS_PICKUP', 'COLLEGE_STORE_COUNTER'];

function isNonNegativeInt(val) {
  return Number.isSafeInteger(val) && val >= 0;
}

function isPositiveInt(val) {
  return Number.isSafeInteger(val) && val > 0;
}

const purchaseItemSnapshotSchema = new Schema(
  {
    listingId: {
      type: Schema.Types.ObjectId,
      ref: 'RentalItem',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    subcategory: {
      type: String,
      trim: true,
      default: '',
    },
    productCondition: {
      type: String,
      enum: ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'],
      required: true,
    },
    sellerType: {
      type: String,
      enum: ['STUDENT', 'COLLEGE'],
      required: true,
    },
    thumbnailUrl: {
      type: String,
      trim: true,
      default: null,
    },
    quantity: {
      type: Number,
      required: true,
      validate: {
        validator: isPositiveInt,
        message: 'Item quantity must be a positive integer',
      },
    },
    unitPricePaise: {
      type: Number,
      required: true,
      validate: {
        validator: isPositiveInt,
        message: 'Unit price in paise must be a positive integer',
      },
    },
    lineTotalPaise: {
      type: Number,
      required: true,
      validate: {
        validator: isPositiveInt,
        message: 'Line total in paise must be a positive integer',
      },
    },
  },
  { _id: false }
);

const purchaseStatusHistorySchema = new Schema(
  {
    fromStatus: {
      type: String,
      enum: [...PURCHASE_ORDER_STATUSES, null],
      default: null,
    },
    toStatus: {
      type: String,
      enum: PURCHASE_ORDER_STATUSES,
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
      required: true,
      default: Date.now,
    },
  },
  { _id: true }
);

const purchaseOrderSchema = new Schema(
  {
    orderNumber: {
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
    buyerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sellerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sellerType: {
      type: String,
      enum: ['STUDENT', 'COLLEGE'],
      required: true,
    },
    storeNameSnapshot: {
      type: String,
      trim: true,
      default: null,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    items: {
      type: [purchaseItemSnapshotSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0 && arr.length <= 20,
        message: 'Purchase order must include between 1 and 20 items',
      },
    },
    currency: {
      type: String,
      enum: ['INR'],
      default: 'INR',
      immutable: true,
    },
    subtotalPaise: {
      type: Number,
      required: true,
      validate: {
        validator: isPositiveInt,
        message: 'subtotalPaise must be a positive integer',
      },
    },
    totalPaise: {
      type: Number,
      required: true,
      validate: {
        validator: isPositiveInt,
        message: 'totalPaise must be a positive integer',
      },
    },
    paymentStatus: {
      type: String,
      enum: PURCHASE_PAYMENT_STATUSES,
      default: 'PENDING',
      required: true,
    },
    orderStatus: {
      type: String,
      enum: PURCHASE_ORDER_STATUSES,
      default: 'PENDING_PAYMENT',
      required: true,
    },
    fulfillmentMethod: {
      type: String,
      enum: PURCHASE_FULFILLMENT_METHODS,
      default: 'CAMPUS_PICKUP',
      required: true,
    },
    pickupDetails: {
      location: { type: String, trim: true, maxlength: 150, default: '' },
      instructions: { type: String, trim: true, maxlength: 300, default: '' },
      note: { type: String, trim: true, maxlength: 300, default: '' },
    },
    reservationExpiresAt: {
      type: Date,
      default: null,
    },
    inventoryReleased: {
      type: Boolean,
      default: false,
      required: true,
    },
    cancellationStatus: {
      type: String,
      enum: ['NONE', 'REQUESTED', 'CANCELLED'],
      default: 'NONE',
      required: true,
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    cancelledById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    refundStatus: {
      type: String,
      enum: ['NONE', 'PENDING', 'PARTIAL', 'FULL'],
      default: 'NONE',
      required: true,
    },
    refundedAmountPaise: {
      type: Number,
      default: 0,
      validate: {
        validator: isNonNegativeInt,
        message: 'refundedAmountPaise must be a non-negative integer',
      },
    },
    paidAt: { type: Date, default: null },
    confirmedAt: { type: Date, default: null },
    preparingAt: { type: Date, default: null },
    readyForPickupAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    expiredAt: { type: Date, default: null },
    statusHistory: {
      type: [purchaseStatusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

purchaseOrderSchema.index({ buyerId: 1, createdAt: -1 });
purchaseOrderSchema.index({ sellerId: 1, sellerType: 1, createdAt: -1 });
purchaseOrderSchema.index({ collegeId: 1, sellerType: 1, orderStatus: 1, createdAt: -1 });
purchaseOrderSchema.index({ orderStatus: 1, reservationExpiresAt: 1 });
purchaseOrderSchema.index(
  { buyerId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: 'string', $gt: '' },
    },
  }
);

export function sanitizePurchaseOrder(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };

  const sellerType = obj.sellerType || 'STUDENT';

  const buyer =
    obj.buyerId && typeof obj.buyerId === 'object' && obj.buyerId.fullName
      ? {
          id: String(obj.buyerId._id),
          fullName: obj.buyerId.fullName,
          department: obj.buyerId.department ?? null,
          academicYear: obj.buyerId.academicYear ?? null,
          profileImage: obj.buyerId.profileImage ?? null,
        }
      : null;

  const seller =
    sellerType === 'COLLEGE'
      ? {
          id: null,
          fullName: obj.storeNameSnapshot || 'Official College Store',
          isOfficialStore: true,
        }
      : obj.sellerId && typeof obj.sellerId === 'object' && obj.sellerId.fullName
        ? {
            id: String(obj.sellerId._id),
            fullName: obj.sellerId.fullName,
            department: obj.sellerId.department ?? null,
            academicYear: obj.sellerId.academicYear ?? null,
            profileImage: obj.sellerId.profileImage ?? null,
            isOfficialStore: false,
          }
        : null;

  const college =
    obj.collegeId && typeof obj.collegeId === 'object' && obj.collegeId.name
      ? {
          id: String(obj.collegeId._id),
          name: obj.collegeId.name,
          storeName: obj.collegeId.storeName || obj.storeNameSnapshot || `${obj.collegeId.name} Official Store`,
        }
      : null;

  const history = Array.isArray(obj.statusHistory) ? obj.statusHistory.slice(-25) : [];

  return {
    id: String(obj._id),
    orderNumber: obj.orderNumber,
    buyerId: obj.buyerId?._id ? String(obj.buyerId._id) : String(obj.buyerId),
    buyer,
    sellerId:
      sellerType === 'COLLEGE'
        ? null
        : obj.sellerId?._id
          ? String(obj.sellerId._id)
          : String(obj.sellerId),
    seller,
    sellerType,
    storeNameSnapshot: obj.storeNameSnapshot || null,
    collegeId: obj.collegeId?._id ? String(obj.collegeId._id) : String(obj.collegeId),
    college,
    items: (obj.items || []).map((item) => ({
      listingId: item.listingId?._id ? String(item.listingId._id) : String(item.listingId),
      title: item.title,
      slug: item.slug || '',
      category: item.category,
      subcategory: item.subcategory || '',
      productCondition: item.productCondition,
      sellerType: item.sellerType,
      thumbnailUrl: item.thumbnailUrl ?? null,
      quantity: item.quantity,
      unitPricePaise: item.unitPricePaise,
      lineTotalPaise: item.lineTotalPaise,
    })),
    currency: obj.currency || 'INR',
    subtotalPaise: obj.subtotalPaise,
    totalPaise: obj.totalPaise,
    paymentStatus: obj.paymentStatus,
    orderStatus: obj.orderStatus,
    fulfillmentMethod: obj.fulfillmentMethod,
    pickupDetails: {
      location: obj.pickupDetails?.location || '',
      instructions: obj.pickupDetails?.instructions || '',
      note: obj.pickupDetails?.note || '',
    },
    reservationExpiresAt: obj.reservationExpiresAt ?? null,
    inventoryReleased: Boolean(obj.inventoryReleased),
    cancellationStatus: obj.cancellationStatus || 'NONE',
    cancellationReason: obj.cancellationReason || '',
    cancelledAt: obj.cancelledAt ?? null,
    refundStatus: obj.refundStatus || 'NONE',
    refundedAmountPaise: obj.refundedAmountPaise ?? 0,
    paidAt: obj.paidAt ?? null,
    confirmedAt: obj.confirmedAt ?? null,
    preparingAt: obj.preparingAt ?? null,
    readyForPickupAt: obj.readyForPickupAt ?? null,
    completedAt: obj.completedAt ?? null,
    expiredAt: obj.expiredAt ?? null,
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

export const PurchaseOrder = mongoose.model('PurchaseOrder', purchaseOrderSchema);
