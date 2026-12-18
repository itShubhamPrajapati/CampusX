import mongoose from 'mongoose';

const { Schema } = mongoose;

export const REFUND_STATUSES = ['PENDING', 'PROCESSED', 'FAILED'];
export const REFUND_REASONS = [
  'DISPUTE_SETTLEMENT',
  'BOOKING_CANCELLATION',
  'SERVICE_ORDER_CANCELLATION',
  'PURCHASE_CANCELLATION',
  'ADMIN_ADJUSTMENT',
];

function isPositiveSafeInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

const refundSchema = new Schema(
  {
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: 'Payment',
      required: true,
    },
    targetType: {
      type: String,
      enum: ['BOOKING', 'SERVICE_ORDER', 'PURCHASE'],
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
    disputeId: {
      type: Schema.Types.ObjectId,
      ref: 'Dispute',
      default: null,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    provider: {
      type: String,
      enum: ['RAZORPAY', 'MOCK'],
      default: 'RAZORPAY',
      required: true,
    },
    providerEnvironment: {
      type: String,
      enum: ['TEST', 'MOCK'],
      default: 'TEST',
      required: true,
    },
    providerPaymentId: {
      type: String,
      required: true,
      trim: true,
    },
    providerRefundId: {
      type: String,
      trim: true,
      default: null,
    },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: isPositiveSafeInteger,
        message: 'Refund amount in paise must be a positive integer.',
      },
    },
    currency: {
      type: String,
      default: 'INR',
      immutable: true,
      required: true,
    },
    status: {
      type: String,
      enum: REFUND_STATUSES,
      default: 'PENDING',
      required: true,
    },
    reasonCategory: {
      type: String,
      enum: REFUND_REASONS,
      required: true,
    },
    reasonNote: {
      type: String,
      trim: true,
      required: true,
      maxlength: 400,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: null,
    },
    initiatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    failureReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

refundSchema.index({ paymentId: 1, createdAt: -1 });
refundSchema.index({ collegeId: 1, status: 1, createdAt: -1 });
refundSchema.index(
  { providerRefundId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      providerRefundId: { $type: 'string', $gt: '' },
    },
  }
);
refundSchema.index(
  { paymentId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: 'string', $gt: '' },
    },
  }
);

export function sanitizeRefund(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: obj._id.toString(),
    paymentId: obj.paymentId?._id ? obj.paymentId._id.toString() : String(obj.paymentId),
    targetType: obj.targetType,
    bookingId: obj.bookingId ? String(obj.bookingId) : null,
    serviceOrderId: obj.serviceOrderId ? String(obj.serviceOrderId) : null,
    purchaseOrderId: obj.purchaseOrderId ? String(obj.purchaseOrderId) : null,
    disputeId: obj.disputeId ? String(obj.disputeId) : null,
    collegeId: obj.collegeId ? String(obj.collegeId) : null,
    provider: obj.provider,
    providerEnvironment: obj.providerEnvironment,
    providerPaymentId: obj.providerPaymentId,
    providerRefundId: obj.providerRefundId || null,
    amountPaise: obj.amountPaise,
    currency: obj.currency,
    status: obj.status,
    reasonCategory: obj.reasonCategory,
    reasonNote: obj.reasonNote,
    failureReason: obj.failureReason || '',
    initiatedBy: obj.initiatedBy ? String(obj.initiatedBy) : null,
    processedAt: obj.processedAt ?? null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const Refund = mongoose.model('Refund', refundSchema);
