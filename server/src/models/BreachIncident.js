import mongoose from 'mongoose';

export const INCIDENT_CATEGORIES = [
  'UNAUTHORIZED_ACCESS',
  'CREDENTIAL_COMPROMISE',
  'CROSS_COLLEGE_EXPOSURE',
  'STORAGE_MISCONFIGURATION',
  'VENDOR_BREACH',
  'ACCIDENTAL_DISCLOSURE',
  'OTHER',
];

export const INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export const INCIDENT_STATUSES = [
  'DETECTED',
  'CONTAINING',
  'INVESTIGATING',
  'NOTIFICATION_PENDING_APPROVAL',
  'NOTIFIED',
  'REMEDIATED',
  'CLOSED',
];

const incidentEventSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const notificationLogEntrySchema = new mongoose.Schema(
  {
    recipientType: { type: String, enum: ['DPBI', 'DATA_PRINCIPALS', 'INTERNAL_SECURITY'], required: true },
    channel: { type: String, required: true, trim: true, maxlength: 120 },
    dispatchedAt: { type: Date, required: true, default: Date.now },
    recordedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    referenceId: { type: String, trim: true, maxlength: 160, default: '' },
    summary: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { _id: false }
);

const breachIncidentSchema = new mongoose.Schema(
  {
    incidentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    collegeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    category: {
      type: String,
      enum: INCIDENT_CATEGORIES,
      required: true,
    },
    severity: {
      type: String,
      enum: INCIDENT_SEVERITIES,
      required: true,
      default: 'MEDIUM',
    },
    detectedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    affectedSystems: {
      type: [String],
      default: [],
    },
    dataCategoriesInvolved: {
      type: [String],
      default: [],
    },
    estimatedAffectedPrincipalsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    impactAssessment: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    containmentActions: {
      type: String,
      default: '',
      trim: true,
      maxlength: 3000,
    },
    remediationPlan: {
      type: String,
      default: '',
      trim: true,
      maxlength: 3000,
    },
    lessonsLearned: {
      type: String,
      default: '',
      trim: true,
      maxlength: 3000,
    },
    status: {
      type: String,
      enum: INCIDENT_STATUSES,
      default: 'DETECTED',
      index: true,
    },
    responsibleReviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    dpbiInitialDueAt: {
      type: Date,
      required: true,
    },
    dpbiDetailedDueAt: {
      type: Date,
      required: true,
      index: true,
    },
    notificationDecision: {
      notifyDpbi: { type: Boolean, default: false },
      notifyPrincipals: { type: Boolean, default: false },
      decisionStatus: {
        type: String,
        enum: ['PENDING_REVIEW', 'APPROVED_FOR_MANUAL_DISPATCH', 'NOT_REQUIRED'],
        default: 'PENDING_REVIEW',
      },
      approvedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      approvedAt: { type: Date, default: null },
      decisionRationale: { type: String, trim: true, maxlength: 1500, default: '' },
    },
    notificationHistory: {
      type: [notificationLogEntrySchema],
      default: [],
    },
    timeline: {
      type: [incidentEventSchema],
      default: [],
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

breachIncidentSchema.index({ createdAt: -1 });

export function sanitizeBreachIncident(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(obj._id),
    incidentNumber: obj.incidentNumber,
    collegeId: obj.collegeId ? String(obj.collegeId) : null,
    title: obj.title,
    category: obj.category,
    severity: obj.severity,
    detectedAt: obj.detectedAt,
    affectedSystems: Array.isArray(obj.affectedSystems) ? obj.affectedSystems : [],
    dataCategoriesInvolved: Array.isArray(obj.dataCategoriesInvolved)
      ? obj.dataCategoriesInvolved
      : [],
    estimatedAffectedPrincipalsCount: obj.estimatedAffectedPrincipalsCount ?? 0,
    impactAssessment: obj.impactAssessment,
    containmentActions: obj.containmentActions || '',
    remediationPlan: obj.remediationPlan || '',
    lessonsLearned: obj.lessonsLearned || '',
    status: obj.status,
    responsibleReviewerId: obj.responsibleReviewerId?._id
      ? String(obj.responsibleReviewerId._id)
      : obj.responsibleReviewerId
        ? String(obj.responsibleReviewerId)
        : null,
    dpbiInitialDueAt: obj.dpbiInitialDueAt,
    dpbiDetailedDueAt: obj.dpbiDetailedDueAt,
    notificationDecision: {
      notifyDpbi: Boolean(obj.notificationDecision?.notifyDpbi),
      notifyPrincipals: Boolean(obj.notificationDecision?.notifyPrincipals),
      decisionStatus: obj.notificationDecision?.decisionStatus || 'PENDING_REVIEW',
      approvedById: obj.notificationDecision?.approvedById
        ? String(obj.notificationDecision.approvedById)
        : null,
      approvedAt: obj.notificationDecision?.approvedAt ?? null,
      decisionRationale: obj.notificationDecision?.decisionRationale || '',
    },
    notificationHistory: Array.isArray(obj.notificationHistory) ? obj.notificationHistory : [],
    timeline: Array.isArray(obj.timeline)
      ? obj.timeline.map((evt) => ({
          action: evt.action,
          fromStatus: evt.fromStatus || null,
          toStatus: evt.toStatus,
          note: evt.note || '',
          createdAt: evt.createdAt,
        }))
      : [],
    closedAt: obj.closedAt ?? null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const BreachIncident = mongoose.model('BreachIncident', breachIncidentSchema);
