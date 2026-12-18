import crypto from 'node:crypto';
import mongoose from 'mongoose';

const { Schema } = mongoose;

export const PAYMENT_PROVIDERS = ['MOCK', 'RAZORPAY'];
export const PAYMENT_ENVIRONMENTS = ['MOCK', 'TEST'];
export const PAYMENT_TARGET_TYPES = ['BOOKING', 'SERVICE_ORDER', 'PURCHASE'];
export const PAYMENT_STATUSES = [
  'CREATED',
  'INITIATED',
  'PENDING',
  'AUTHORIZED',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
  'REFUND_PENDING',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
];
export const PAID_PAYMENT_STATUSES = [
  'SUCCEEDED',
  'REFUND_PENDING',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
];
export const OPEN_PAYMENT_STATUSES = ['CREATED', 'INITIATED', 'PENDING', 'AUTHORIZED'];
export const MOCK_PAYMENT_METHODS = ['MOCK_UPI', 'MOCK_CARD', 'MOCK_NETBANKING', 'MOCK_WALLET'];
export const PAYMENT_METHODS = [
  ...MOCK_PAYMENT_METHODS,
  'RAZORPAY_CHECKOUT',
  'UPI',
  'CARD',
  'NETBANKING',
  'WALLET',
  'EMI',
  'PAYLATER',
  'OTHER',
];
export const PAYMENT_REFUND_STATUSES = ['NONE', 'PENDING', 'PARTIAL', 'FULL'];

function isNonNegativeSafeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

const paiseField = (defaultValue = 0) => ({
  type: Number,
  required: true,
  default: defaultValue,
  validate: {
    validator: isNonNegativeSafeInteger,
    message: 'Amount in paise must be a non-negative integer',
  },
});

const paymentSchema = new Schema(
  {
    targetType: {
      type: String,
      enum: PAYMENT_TARGET_TYPES,
      default: 'BOOKING',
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
    renterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    itemId: {
      type: Schema.Types.ObjectId,
      ref: 'RentalItem',
      default: null,
    },
    buyerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    providerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    serviceId: {
      type: Schema.Types.ObjectId,
      ref: 'Service',
      default: null,
    },
    sellerType: {
      type: String,
      enum: ['STUDENT', 'COLLEGE', null],
      default: null,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    provider: {
      type: String,
      enum: PAYMENT_PROVIDERS,
      default: 'MOCK',
      required: true,
    },
    providerEnvironment: {
      type: String,
      enum: PAYMENT_ENVIRONMENTS,
      default: 'MOCK',
      required: true,
    },
    transactionReference: {
      type: String,
      trim: true,
      default: () => `CX-TXN-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
    },
    orderReceipt: {
      type: String,
      trim: true,
      default: '',
    },
    providerOrderId: {
      type: String,
      trim: true,
      default: null,
    },
    providerPaymentId: {
      type: String,
      trim: true,
      default: null,
    },
    providerStatus: {
      type: String,
      trim: true,
      default: '',
    },
    checkoutSignatureVerified: {
      type: Boolean,
      default: false,
      required: true,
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
    currency: {
      type: String,
      default: 'INR',
      immutable: true,
      required: true,
    },
    rentalAmountPaise: paiseField(0),
    serviceAmountPaise: paiseField(0),
    purchaseAmountPaise: paiseField(0),
    depositAmountPaise: paiseField(0),
    totalPayablePaise: paiseField(0),
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'INITIATED',
      required: true,
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'MOCK_UPI',
      required: true,
    },
    isDemoSimulation: {
      type: Boolean,
      default: true,
      required: true,
    },
    receiptNumber: {
      type: String,
      trim: true,
      default: '',
    },
    failureCode: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    failureDescription: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    failureReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    refundedAmountPaise: paiseField(0),
    refundStatus: {
      type: String,
      enum: PAYMENT_REFUND_STATUSES,
      default: 'NONE',
      required: true,
    },
    initiatedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    authorizedAt: {
      type: Date,
      default: null,
    },
    capturedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    failedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    expiredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

paymentSchema.pre('validate', function validatePaymentTarget() {
  if (this.targetType === 'BOOKING') {
    if (!this.bookingId || this.serviceOrderId || this.purchaseOrderId) {
      throw new Error('BOOKING payments must include bookingId and omit serviceOrderId/purchaseOrderId.');
    }
    if (!this.renterId || !this.ownerId || !this.itemId) {
      throw new Error('BOOKING payments require renterId, ownerId, and itemId.');
    }
  } else if (this.targetType === 'SERVICE_ORDER') {
    if (!this.serviceOrderId || this.bookingId || this.purchaseOrderId) {
      throw new Error('SERVICE_ORDER payments must include serviceOrderId and omit bookingId/purchaseOrderId.');
    }
    if (!this.buyerId || !this.providerId || !this.serviceId) {
      throw new Error('SERVICE_ORDER payments require buyerId, providerId, and serviceId.');
    }
  } else if (this.targetType === 'PURCHASE') {
    if (!this.purchaseOrderId || this.bookingId || this.serviceOrderId) {
      throw new Error('PURCHASE payments must include purchaseOrderId and omit bookingId/serviceOrderId.');
    }
    if (!this.buyerId || !this.ownerId) {
      throw new Error('PURCHASE payments require buyerId and ownerId.');
    }
  }
});

paymentSchema.index(
  { providerOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      providerOrderId: { $type: 'string', $gt: '' },
    },
  }
);
paymentSchema.index(
  { providerPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      providerPaymentId: { $type: 'string', $gt: '' },
    },
  }
);
paymentSchema.index(
  { bookingId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: PAID_PAYMENT_STATUSES },
      bookingId: { $type: 'objectId' },
    },
  }
);
paymentSchema.index(
  { serviceOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: PAID_PAYMENT_STATUSES },
      serviceOrderId: { $type: 'objectId' },
    },
  }
);
paymentSchema.index(
  { purchaseOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: PAID_PAYMENT_STATUSES },
      purchaseOrderId: { $type: 'objectId' },
    },
  }
);
paymentSchema.index(
  { renterId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      renterId: { $type: 'objectId' },
      idempotencyKey: { $type: 'string', $gt: '' },
    },
  }
);
paymentSchema.index(
  { buyerId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      buyerId: { $type: 'objectId' },
      idempotencyKey: { $type: 'string', $gt: '' },
    },
  }
);
paymentSchema.index({ bookingId: 1, createdAt: -1 });
paymentSchema.index({ serviceOrderId: 1, createdAt: -1 });
paymentSchema.index({ purchaseOrderId: 1, createdAt: -1 });
paymentSchema.index({ renterId: 1, createdAt: -1 });
paymentSchema.index({ ownerId: 1, createdAt: -1 });
paymentSchema.index({ buyerId: 1, createdAt: -1 });
paymentSchema.index({ providerId: 1, createdAt: -1 });
paymentSchema.index({ collegeId: 1, status: 1, createdAt: -1 });

export function sanitizePayment(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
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
    id: obj._id.toString(),
    targetType: obj.targetType || 'BOOKING',
    bookingId: formatRef(obj.bookingId),
    serviceOrderId: formatRef(obj.serviceOrderId),
    purchaseOrderId: formatRef(obj.purchaseOrderId),
    renterId: formatRef(obj.renterId),
    ownerId: formatRef(obj.ownerId),
    itemId: formatRef(obj.itemId),
    buyerId: formatRef(obj.buyerId),
    providerId: formatRef(obj.providerId),
    serviceId: formatRef(obj.serviceId),
    sellerType: obj.sellerType || null,
    collegeId: formatRef(obj.collegeId),
    provider: obj.provider,
    providerEnvironment: obj.providerEnvironment || (obj.provider === 'RAZORPAY' ? 'TEST' : 'MOCK'),
    transactionReference:
      obj.transactionReference ||
      obj.receiptNumber ||
      obj.orderReceipt ||
      obj.providerPaymentId ||
      obj.providerOrderId ||
      obj._id.toString(),
    orderReceipt: obj.orderReceipt || '',
    providerOrderId: obj.providerOrderId || null,
    providerPaymentId: obj.providerPaymentId || null,
    providerStatus: obj.providerStatus || '',
    checkoutSignatureVerified: Boolean(obj.checkoutSignatureVerified),
    currency: obj.currency,
    rentalAmountPaise: obj.rentalAmountPaise ?? 0,
    serviceAmountPaise: obj.serviceAmountPaise ?? 0,
    purchaseAmountPaise: obj.purchaseAmountPaise ?? 0,
    depositAmountPaise: obj.depositAmountPaise ?? 0,
    totalPayablePaise: obj.totalPayablePaise,
    status: obj.status,
    paymentMethod: obj.paymentMethod,
    isDemoSimulation: Boolean(obj.isDemoSimulation),
    isSimulated:
      obj.provider === 'MOCK' ||
      obj.providerEnvironment === 'TEST' ||
      Boolean(obj.isDemoSimulation),
    receiptNumber: obj.receiptNumber || '',
    failureCode: obj.failureCode || '',
    failureDescription: obj.failureDescription || '',
    failureReason: obj.failureReason || '',
    refundedAmountPaise: obj.refundedAmountPaise ?? 0,
    refundStatus: obj.refundStatus || 'NONE',
    initiatedAt: obj.initiatedAt ?? null,
    expiresAt: obj.expiresAt ?? null,
    authorizedAt: obj.authorizedAt ?? null,
    capturedAt: obj.capturedAt ?? null,
    completedAt: obj.completedAt ?? null,
    failedAt: obj.failedAt ?? null,
    cancelledAt: obj.cancelledAt ?? null,
    expiredAt: obj.expiredAt ?? null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const Payment = mongoose.model('Payment', paymentSchema);
