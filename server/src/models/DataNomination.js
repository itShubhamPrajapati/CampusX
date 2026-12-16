import mongoose from 'mongoose';

const nominationHistorySchema = new mongoose.Schema(
  {
    action: { type: String, enum: ['SET', 'UPDATED', 'REVOKED'], required: true },
    timestamp: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: false }
);

const dataNominationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    nomineeName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    nomineeRelationship: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    nomineeContactEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 160,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'REVOKED'],
      default: 'ACTIVE',
    },
    consentConfirmedByPrincipal: {
      type: Boolean,
      required: true,
      default: true,
    },
    history: {
      type: [nominationHistorySchema],
      default: [],
    },
  },
  { timestamps: true }
);

export function sanitizeDataNomination(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    userId: String(obj.userId),
    nomineeName: obj.nomineeName,
    nomineeRelationship: obj.nomineeRelationship,
    nomineeContactEmail: obj.nomineeContactEmail,
    status: obj.status,
    consentConfirmedByPrincipal: Boolean(obj.consentConfirmedByPrincipal),
    history: Array.isArray(obj.history) ? obj.history : [],
    updatedAt: obj.updatedAt,
    createdAt: obj.createdAt,
  };
}

export const DataNomination = mongoose.model('DataNomination', dataNominationSchema);
