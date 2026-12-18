import { z } from 'zod';

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .email('Please enter a valid email address');

export const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters long')
  .max(128, 'Password must not exceed 128 characters')
  .refine((val) => /[A-Za-z]/.test(val) && /[0-9]/.test(val), {
    message: 'Password must include at least one letter and one number',
  });

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name must not exceed 100 characters'),
    email: emailField,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    termsAccepted: z.boolean().optional(),
    coreNoticeAccepted: z.boolean().optional(),
    noticeVersion: z.string().trim().min(1).max(40).optional(),
    declaredAdult: z.boolean().optional(),
    optionalConsents: z
      .object({
        publicReputationProfile: z.boolean().optional().default(false),
        platformUpdatesEmail: z.boolean().optional().default(false),
      })
      .optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const verifyEmailSchema = z.object({
  email: emailField,
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Verification code must be a 6-digit number'),
});

export const resendVerificationSchema = z.object({
  email: emailField,
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Password is required').max(128),
});

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20, 'Invalid or missing password reset token'),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const confirmMfaEnrollmentSchema = z.object({
  password: z.string().min(1, 'Current password is required').max(128),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit authenticator code'),
});

export const disableMfaSchema = z.object({
  password: z.string().min(1, 'Current password is required').max(128),
  code: z.string().trim().min(6, 'Enter a 6-digit authenticator code or recovery code').max(32),
});

export const firebaseRegisterSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name must not exceed 100 characters')
    .optional(),
  coreNoticeAccepted: z.boolean().optional(),
  noticeVersion: z.string().trim().min(1).max(40).optional(),
  declaredAdult: z.boolean().optional(),
  optionalConsents: z
    .object({
      publicReputationProfile: z.boolean().optional().default(false),
      platformUpdatesEmail: z.boolean().optional().default(false),
    })
    .optional(),
});

export const verifyMfaLoginSchema = z.object({
  mfaChallengeToken: z.string().trim().min(20, 'Missing MFA challenge token'),
  code: z.string().trim().min(6, 'Enter a 6-digit authenticator code or recovery code').max(32),
});
