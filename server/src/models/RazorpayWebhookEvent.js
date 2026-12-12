import mongoose from 'mongoose';

const { Schema } = mongoose;

export const WEBHOOK_PROCESSING_STATUSES = [
  'RECEIVED',
  'PROCESSED',
  'IGNORED_DUPLICATE',
  'IGNORED_UNHANDLED',
  'FAILED',
];

const razorpayWebhookEventSchema = new Schema(
  {
    provider: {
      type: String,
      enum: ['RAZORPAY'],
      default: 'RAZORPAY',
      required: true,
    },
    providerEnvironment: {
      type: String,
      enum: ['TEST'],
      default: 'TEST',
      required: true,
    },
    providerEventId: {
      type: String,
      required: true,
      trim: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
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
    providerRefundId: {
      type: String,
      trim: true,
      default: null,
    },
    signatureVerified: {
      type: Boolean,
      required: true,
      default: false,
    },
    processingStatus: {
      type: String,
      enum: WEBHOOK_PROCESSING_STATUSES,
      default: 'RECEIVED',
      required: true,
    },
    lastError: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    receivedAt: {
      type: Date,
      default: Date.now,
      required: true,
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

razorpayWebhookEventSchema.index({ providerEventId: 1 }, { unique: true });
razorpayWebhookEventSchema.index({ eventType: 1, receivedAt: -1 });
razorpayWebhookEventSchema.index({ providerOrderId: 1 });
razorpayWebhookEventSchema.index({ providerPaymentId: 1 });

export const RazorpayWebhookEvent = mongoose.model(
  'RazorpayWebhookEvent',
  razorpayWebhookEventSchema
);
