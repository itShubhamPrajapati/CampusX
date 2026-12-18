import mongoose from 'mongoose';

const { Schema } = mongoose;

export const AUDIT_TARGET_TYPES = Object.freeze([
  'USER',
  'COLLEGE',
  'RENTAL_ITEM',
  'SERVICE',
  'BOOKING',
  'PURCHASE_ORDER',
  'PAYMENT',
  'REFUND',
  'SERVICE_ORDER',
  'DISPUTE',
  'REPORT',
  'REVIEW',
  'PLATFORM_SETTING',
  'EXPORT',
  'SYSTEM',
  'PRIVACY_NOTICE',
  'PRIVACY_CONSENT',
  'PRIVACY_REQUEST',
  'DATA_NOMINATION',
  'PRIVACY_GRIEVANCE',
  'PARENTAL_CONSENT',
  'BREACH_INCIDENT',
  'VENDOR_PROCESSOR',
  'RETENTION_POLICY',
  'RETENTION_JOB',
]);

const auditLogSchema = new Schema(
  {
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actorRole: {
      type: String,
      enum: ['STUDENT', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM'],
      required: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      default: null,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 100,
    },
    targetType: {
      type: String,
      enum: AUDIT_TARGET_TYPES,
      required: true,
    },
    targetId: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
      required: true,
    },
  },
  {
    versionKey: false,
  }
);

function rejectAuditMutation() {
  throw new Error('AuditLog is append-only and cannot be modified or deleted.');
}

auditLogSchema.pre('updateOne', rejectAuditMutation);
auditLogSchema.pre('updateMany', rejectAuditMutation);
auditLogSchema.pre('findOneAndUpdate', rejectAuditMutation);
auditLogSchema.pre('deleteOne', { document: false, query: true }, rejectAuditMutation);
auditLogSchema.pre('deleteMany', rejectAuditMutation);
auditLogSchema.pre('findOneAndDelete', rejectAuditMutation);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ collegeId: 1, createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });

export function sanitizeAuditLog(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const actorObj = obj.actorId && typeof obj.actorId === 'object' && obj.actorId._id ? obj.actorId : null;

  return {
    id: obj._id.toString(),
    actorId: actorObj ? actorObj._id.toString() : obj.actorId?.toString() || null,
    actor: actorObj
      ? {
          id: actorObj._id.toString(),
          fullName: actorObj.fullName,
          role: actorObj.role,
        }
      : null,
    actorRole: obj.actorRole,
    collegeId: obj.collegeId ? obj.collegeId.toString() : null,
    action: obj.action,
    targetType: obj.targetType,
    targetId: obj.targetId || null,
    reason: obj.reason || '',
    metadata: obj.metadata ?? null,
    createdAt: obj.createdAt,
  };
}

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
