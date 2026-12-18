import { z } from 'zod';
import { DPDP_REQUEST_STATUSES, DPDP_REQUEST_TYPES } from '../../models/DataPrincipalRequest.js';
import { GRIEVANCE_CATEGORIES, GRIEVANCE_STATUSES } from '../../models/PrivacyGrievance.js';
import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '../../models/BreachIncident.js';
import { ALL_DPDP_PURPOSE_KEYS } from './privacy.config.js';

const USER_ALLOWED_CONSENT_METHODS = [
  'SIGNUP_NOTICE',
  'PRIVACY_CENTER',
  'FEATURE_PROMPT',
  'RECONSENT_MODAL',
];

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier.');
const purposeKeyEnum = z.enum(ALL_DPDP_PURPOSE_KEYS);

export const consentChoicesSchema = z.object({
  noticeVersion: z.string().trim().min(1).max(40).optional(),
  collectionMethod: z.enum(USER_ALLOWED_CONSENT_METHODS).optional().default('PRIVACY_CENTER'),
  reason: z.string().trim().max(300).optional().default(''),
  choices: z
    .array(
      z.object({
        purposeKey: purposeKeyEnum,
        granted: z.boolean(),
      })
    )
    .min(1)
    .max(12),
});

export const withdrawConsentSchema = z.object({
  purposeKey: purposeKeyEnum,
  reason: z.string().trim().max(300).optional().default(''),
});

export const createPrivacyRequestSchema = z.object({
  requestType: z.enum(DPDP_REQUEST_TYPES),
  applyImmediately: z.boolean().optional().default(true),
  details: z
    .object({
      fullName: z.string().trim().min(2).max(100).optional(),
      department: z.string().trim().min(2).max(100).optional(),
      reason: z.string().trim().max(1000).optional(),
      note: z.string().trim().max(1000).optional(),
    })
    .optional()
    .default({}),
});

export const accountDeletionSchema = z.object({
  confirmDeletion: z
    .boolean()
    .refine((v) => v === true, 'You must explicitly confirm account deletion.'),
  reason: z.string().trim().max(1000).optional().default(''),
});

export const upsertNominationSchema = z.object({
  nomineeName: z.string().trim().min(2).max(120),
  nomineeRelationship: z.string().trim().min(2).max(80),
  nomineeContactEmail: z.string().trim().email().max(160),
  consentConfirmedByPrincipal: z
    .boolean()
    .refine((v) => v === true, 'Principal confirmation is required to set a DPDP Section 14 nominee.'),
});

export const createGrievanceSchema = z.object({
  category: z.enum(GRIEVANCE_CATEGORIES),
  subject: z.string().trim().min(5).max(200),
  description: z.string().trim().min(15).max(3000),
  relatedRequestId: objectIdSchema.optional().nullable(),
});

export const submitParentalConsentSchema = z.object({
  parentName: z.string().trim().min(2).max(120),
  parentEmail: z.string().trim().email().max(160),
  relationship: z.string().trim().min(2).max(60),
  consentVersion: z.string().trim().min(1).max(40).optional(),
});

export const idParamSchema = z.object({
  id: objectIdSchema,
});

export const userIdParamSchema = z.object({
  userId: objectIdSchema,
});

export const categoryKeyParamSchema = z.object({
  categoryKey: z.string().trim().min(2).max(80),
});

export const publishNoticeSchema = z.object({
  version: z.string().trim().min(3).max(40),
  title: z.string().trim().min(5).max(200),
  summary: z.string().trim().min(20).max(2000),
  effectiveFrom: z.string().datetime().optional(),
  materialChangeRequiredReconsent: z.boolean().default(false),
  languageCode: z.string().trim().min(2).max(12).optional().default('en'),
  dataFiduciaryContact: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    role: z.string().trim().min(2).max(120),
  }),
  dpbiComplaintInfo: z.string().trim().min(10).max(1000),
  sections: z
    .array(
      z.object({
        id: z.string().trim().min(2).max(60),
        title: z.string().trim().min(3).max(160),
        dataCategories: z.array(z.string().trim().min(1)).default([]),
        processingPurposes: z.array(z.string().trim().min(1)).default([]),
        servicesEnabled: z.array(z.string().trim().min(1)).default([]),
        legalBasis: z.string().trim().min(3).max(300),
        recipientsAndProcessors: z.array(z.string().trim().min(1)).default([]),
        retentionSummary: z.string().trim().min(5).max(600),
      })
    )
    .min(1),
  purposes: z
    .array(
      z.object({
        purposeKey: purposeKeyEnum,
        title: z.string().trim().min(3).max(160),
        description: z.string().trim().min(10).max(600),
        servicesEnabled: z.array(z.string().trim().min(1)).default([]),
        dataCategories: z.array(z.string().trim().min(1)).default([]),
        legalBasis: z.string().trim().min(3).max(200),
        requiredForCoreService: z.boolean().default(false),
        withdrawable: z.boolean().default(true),
        withdrawalImpact: z.string().trim().max(400).optional().default(''),
        defaultSelected: z.boolean().default(false),
        reconsentOnMaterialChange: z.boolean().default(true),
      })
    )
    .min(1),
});

export const adminReviewRequestSchema = z.object({
  status: z.enum(DPDP_REQUEST_STATUSES).optional(),
  assignToSelf: z.boolean().optional(),
  identityVerified: z.boolean().optional(),
  executeErasure: z.boolean().optional(),
  responseSummary: z.string().trim().max(2000).optional(),
  closureReason: z.string().trim().max(500).optional(),
  escalationNote: z.string().trim().max(1000).optional(),
  actionNote: z.string().trim().max(1000).optional(),
});

export const adminUpdateGrievanceSchema = z.object({
  status: z.enum(GRIEVANCE_STATUSES).optional(),
  assignToSelf: z.boolean().optional(),
  resolutionSummary: z.string().trim().max(2000).optional(),
  closureReason: z.string().trim().max(500).optional(),
  dpbiEscalationNote: z.string().trim().max(1000).optional(),
  actionNote: z.string().trim().max(1000).optional(),
});

export const createBreachIncidentSchema = z.object({
  collegeId: objectIdSchema.optional().nullable(),
  title: z.string().trim().min(5).max(200),
  category: z.enum(INCIDENT_CATEGORIES),
  severity: z.enum(INCIDENT_SEVERITIES).default('MEDIUM'),
  detectedAt: z.string().datetime().optional(),
  affectedSystems: z.array(z.string().trim().min(1)).default([]),
  dataCategoriesInvolved: z.array(z.string().trim().min(1)).default([]),
  estimatedAffectedPrincipalsCount: z.coerce.number().int().min(0).default(0),
  impactAssessment: z.string().trim().min(10).max(3000),
  containmentActions: z.string().trim().max(3000).optional().default(''),
  remediationPlan: z.string().trim().max(3000).optional().default(''),
});

export const updateBreachIncidentSchema = z.object({
  status: z.enum(INCIDENT_STATUSES).optional(),
  containmentActions: z.string().trim().max(3000).optional(),
  impactAssessment: z.string().trim().max(3000).optional(),
  remediationPlan: z.string().trim().max(3000).optional(),
  lessonsLearned: z.string().trim().max(3000).optional(),
  note: z.string().trim().max(1000).optional(),
  notificationDecision: z
    .object({
      notifyDpbi: z.boolean(),
      notifyPrincipals: z.boolean(),
      decisionStatus: z.enum([
        'PENDING_REVIEW',
        'APPROVED_FOR_MANUAL_DISPATCH',
        'NOT_REQUIRED',
      ]),
      decisionRationale: z.string().trim().max(1500).optional().default(''),
    })
    .optional(),
  recordNotification: z
    .object({
      recipientType: z.enum(['DPBI', 'DATA_PRINCIPALS', 'INTERNAL_SECURITY']),
      channel: z.string().trim().min(2).max(120),
      referenceId: z.string().trim().max(160).optional().default(''),
      summary: z.string().trim().min(5).max(1000),
    })
    .optional(),
});

export const upsertVendorSchema = z.object({
  vendorKey: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(140),
  category: z.string().trim().min(2).max(100),
  dataCategoriesShared: z.array(z.string().trim().min(1)).default([]),
  purposes: z.array(z.string().trim().min(1)).default([]),
  accessLevel: z.string().trim().min(3).max(200),
  reviewStatus: z.enum(['VERIFIED', 'PENDING_LEGAL_REVIEW', 'RESTRICTED']),
  dpaStatus: z.enum(['SIGNED', 'STANDARD_TERMS_UNREVIEWED', 'NOT_APPLICABLE', 'PENDING']),
  retentionResponsibility: z.string().trim().min(5).max(400),
  deletionSlaDays: z.coerce.number().int().min(0).max(3650).default(30),
  incidentContact: z.string().trim().min(3).max(200),
  hostingRegion: z.string().trim().max(160).optional().default(''),
  crossBorderNotes: z.string().trim().max(600).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

export const updateRetentionRuleSchema = z.object({
  retentionDays: z.coerce.number().int().min(1).max(36500).optional(),
  autoRunEnabled: z.boolean().optional(),
  preNoticeHours: z.coerce.number().int().min(0).max(720).optional(),
});

export const runRetentionSchema = z.object({
  dryRun: z.boolean().optional().default(true),
});

export const legalHoldSchema = z.object({
  active: z.boolean(),
  reason: z.string().trim().max(500).optional().default(''),
});

export const adminPrivacyPermissionsSchema = z.object({
  canManagePrivacyRequests: z.boolean(),
  canManageIncidents: z.boolean(),
  canManageRetention: z.boolean(),
  canViewSensitivePrivacyData: z.boolean(),
});

export const adminReviewParentalConsentSchema = z.object({
  status: z.enum(['PENDING', 'VERIFIED', 'REVOKED', 'REJECTED']),
  note: z.string().trim().max(400).optional().default(''),
});
