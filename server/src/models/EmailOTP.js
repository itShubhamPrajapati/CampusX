import mongoose from 'mongoose';

export const OTP_PURPOSES = ['EMAIL_VERIFICATION'];

const emailOtpSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    index: true,
  },
  otpHash: {
    type: String,
    required: true,
  },
  purpose: {
    type: String,
    enum: OTP_PURPOSES,
    default: 'EMAIL_VERIFICATION',
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true,
  },
  attempts: {
    type: Number,
    default: 0,
    min: 0,
  },
  consumedAt: {
    type: Date,
    default: null,
  },
  invalidatedAt: {
    type: Date,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

emailOtpSchema.index({ email: 1, purpose: 1, createdAt: -1 });

export const EmailOTP = mongoose.model('EmailOTP', emailOtpSchema);
