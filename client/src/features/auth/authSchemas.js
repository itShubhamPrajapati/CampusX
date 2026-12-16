import { z } from 'zod';

export const ACADEMIC_YEAR_OPTIONS = [
  { value: 'FIRST_YEAR', label: 'First Year' },
  { value: 'SECOND_YEAR', label: 'Second Year' },
  { value: 'THIRD_YEAR', label: 'Third Year' },
  { value: 'FOURTH_YEAR', label: 'Fourth Year' },
  { value: 'POSTGRADUATE', label: 'Postgraduate' },
];

export const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters long')
  .max(128, 'Password must not exceed 128 characters')
  .refine((val) => /[A-Za-z]/.test(val) && /[0-9]/.test(val), {
    message: 'Password must include at least one letter and one number',
  });

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name (min 2 characters)').max(100),
    email: z.string().trim().email('Enter a valid college email address'),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password'),
    termsAccepted: z
      .boolean()
      .refine((v) => v === true, 'You must acknowledge the CampusX academic terms to register'),
    coreNoticeAccepted: z
      .boolean()
      .refine(
        (v) => v === true,
        'You must acknowledge the standalone DPDP Privacy Notice for account processing'
      ),
    declaredAdult: z
      .boolean()
      .refine(
        (v) => v === true,
        'You must confirm you are 18+ (under-18 onboarding is disabled pending DPDP Section 9 parental consent legal review)'
      ),
    optionalPublicProfile: z.boolean().optional().default(false),
    optionalPlatformUpdates: z.boolean().optional().default(false),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const verifyEmailSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit numeric verification code'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

export const studentVerificationSchema = z.object({
  studentId: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9/_-]{2,31}$/,
      'Student ID must be 3-32 characters (letters, numbers, -, _, /)'
    ),
  department: z
    .string()
    .trim()
    .min(2, 'Enter your department (e.g. BSc Computer Science)')
    .max(120),
  academicYear: z.enum(
    ['FIRST_YEAR', 'SECOND_YEAR', 'THIRD_YEAR', 'FOURTH_YEAR', 'POSTGRADUATE'],
    { errorMap: () => ({ message: 'Select your academic year' }) }
  ),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  department: z.string().trim().min(2, 'Department must be at least 2 characters').max(120).optional().or(z.literal('')),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter your registered college email address'),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20, 'Valid password reset token is required'),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const rejectReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Enter a clear rejection reason (at least 5 characters)')
    .max(500),
});
