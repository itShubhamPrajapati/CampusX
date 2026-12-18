import mongoose from 'mongoose';

export const USER_ROLES = ['STUDENT', 'ADMIN', 'SUPER_ADMIN'];

export const VERIFICATION_STATUSES = [
  'NOT_SUBMITTED',
  'PENDING_VERIFICATION',
  'VERIFIED',
  'REJECTED',
];

export const ACCOUNT_STATUSES = ['ACTIVE', 'SUSPENDED'];

export const ACADEMIC_YEARS = [
  'FIRST_YEAR',
  'SECOND_YEAR',
  'THIRD_YEAR',
  'FOURTH_YEAR',
  'POSTGRADUATE',
];

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      unique: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    firebaseUid: {
      type: String,
      trim: true,
      default: undefined,
    },
    authProvider: {
      type: String,
      enum: ['legacy', 'firebase'],
      default: 'legacy',
    },
    passwordHash: {
      type: String,
      required: function () {
        return this.authProvider !== 'firebase';
      },
      select: false,
    },
    collegeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      default: null,
    },
    studentId: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },
    department: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    academicYear: {
      type: String,
      enum: [...ACADEMIC_YEARS, null],
      default: null,
    },
    profileImage: {
      type: String,
      trim: true,
      default: null,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'STUDENT',
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'NOT_SUBMITTED',
    },
    verificationSubmittedAt: {
      type: Date,
      default: null,
    },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      default: 'ACTIVE',
    },
    verificationReviewedAt: {
      type: Date,
      default: null,
    },
    verificationReviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verificationRejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    mfa: {
      enabled: {
        type: Boolean,
        default: false,
      },
      secretEncrypted: {
        type: String,
        default: null,
        select: false,
      },
      pendingSecretEncrypted: {
        type: String,
        default: null,
        select: false,
      },
      recoveryCodeHashes: {
        type: [String],
        default: [],
        select: false,
      },
      enrolledAt: {
        type: Date,
        default: null,
      },
      lastVerifiedAt: {
        type: Date,
        default: null,
      },
    },
    privacyPermissions: {
      canManagePrivacyRequests: {
        type: Boolean,
        default: false,
      },
      canManageIncidents: {
        type: Boolean,
        default: false,
      },
      canManageRetention: {
        type: Boolean,
        default: false,
      },
      canViewSensitivePrivacyData: {
        type: Boolean,
        default: false,
      },
    },
    ageDeclaration: {
      declaredAdult: {
        type: Boolean,
        default: null,
      },
      declaredAt: {
        type: Date,
        default: null,
      },
      ageVerificationStatus: {
        type: String,
        enum: [
          'UNDECLARED',
          'SELF_DECLARED_ADULT',
          'CHILD_PENDING_PARENTAL_CONSENT',
          'PARENT_VERIFIED',
          'BLOCKED_UNDER_18',
        ],
        default: 'UNDECLARED',
      },
    },
    privacyPreferences: {
      essentialNoticeVersion: {
        type: String,
        trim: true,
        default: null,
      },
      deletionStatus: {
        type: String,
        enum: ['ACTIVE', 'DELETION_REQUESTED', 'LEGAL_HOLD', 'ANONYMIZED'],
        default: 'ACTIVE',
      },
      deletedAt: {
        type: Date,
        default: null,
      },
      anonymizedAt: {
        type: Date,
        default: null,
      },
      legalHold: {
        active: {
          type: Boolean,
          default: false,
        },
        reason: {
          type: String,
          trim: true,
          maxlength: 500,
          default: '',
        },
        placedAt: {
          type: Date,
          default: null,
        },
        placedById: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          default: null,
        },
      },
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ firebaseUid: 1 }, { unique: true, sparse: true });
userSchema.index(
  { collegeId: 1, studentId: 1 },
  {
    unique: true,
    partialFilterExpression: { studentId: { $type: 'string' } },
  }
);
userSchema.index({ verificationStatus: 1, verificationSubmittedAt: 1 });

export function sanitizeUser(userDoc) {
  if (!userDoc) return null;
  const obj = typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  delete obj.passwordHash;
  delete obj.__v;
  const mfaEnabled = Boolean(obj.mfa?.enabled);
  const mfaEnrolledAt = obj.mfa?.enrolledAt || null;
  delete obj.mfa;

  const isSuperAdmin = obj.role === 'SUPER_ADMIN';
  const rawPerms = obj.privacyPermissions || {};
  const privacyPermissions = {
    canManagePrivacyRequests: isSuperAdmin || Boolean(rawPerms.canManagePrivacyRequests),
    canManageIncidents: isSuperAdmin || Boolean(rawPerms.canManageIncidents),
    canManageRetention: isSuperAdmin || Boolean(rawPerms.canManageRetention),
    canViewSensitivePrivacyData: isSuperAdmin || Boolean(rawPerms.canViewSensitivePrivacyData),
  };

  return {
    id: String(obj._id),
    fullName: obj.fullName,
    email: obj.email,
    collegeId: obj.collegeId?._id ? String(obj.collegeId._id) : obj.collegeId ? String(obj.collegeId) : null,
    college:
      obj.collegeId && typeof obj.collegeId === 'object' && obj.collegeId.name
        ? {
            id: String(obj.collegeId._id),
            name: obj.collegeId.name,
            status: obj.collegeId.status,
          }
        : null,
    studentId: obj.studentId ?? null,
    department: obj.department ?? null,
    academicYear: obj.academicYear ?? null,
    profileImage: obj.profileImage ?? null,
    role: obj.role,
    authProvider: obj.authProvider || 'legacy',
    hasFirebaseIdentity: Boolean(obj.firebaseUid),
    emailVerifiedAt: obj.emailVerifiedAt ?? null,
    isEmailVerified: Boolean(obj.emailVerifiedAt),
    verificationStatus: obj.verificationStatus,
    verificationSubmittedAt: obj.verificationSubmittedAt ?? null,
    accountStatus: obj.accountStatus,
    verificationReviewedAt: obj.verificationReviewedAt ?? null,
    verificationRejectionReason: obj.verificationRejectionReason ?? null,
    mfaEnabled,
    mfaEnrolledAt,
    privacyPermissions,
    ageDeclaration: {
      declaredAdult: obj.ageDeclaration?.declaredAdult ?? null,
      declaredAt: obj.ageDeclaration?.declaredAt ?? null,
      ageVerificationStatus: obj.ageDeclaration?.ageVerificationStatus || 'UNDECLARED',
    },
    privacyPreferences: {
      essentialNoticeVersion: obj.privacyPreferences?.essentialNoticeVersion ?? null,
      deletionStatus: obj.privacyPreferences?.deletionStatus || 'ACTIVE',
      legalHoldActive: Boolean(obj.privacyPreferences?.legalHold?.active),
      anonymizedAt: obj.privacyPreferences?.anonymizedAt ?? null,
    },
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const User = mongoose.model('User', userSchema);
