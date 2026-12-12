import mongoose from 'mongoose';
import { z } from 'zod';
import { ACADEMIC_YEARS } from '../../models/User.js';

export const publicUserIdParamSchema = z.object({
  userId: z
    .string()
    .trim()
    .refine((value) => mongoose.Types.ObjectId.isValid(value), {
      message: 'Invalid user identifier',
    }),
});

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name must not exceed 100 characters')
      .optional(),
    department: z
      .string()
      .trim()
      .min(2, 'Department must be at least 2 characters')
      .max(120, 'Department must not exceed 120 characters')
      .optional(),
    academicYear: z.enum(ACADEMIC_YEARS).optional(),
    profileImage: z
      .string()
      .trim()
      .url('Profile image must be a valid URL')
      .refine(
        (value) => {
          try {
            const parsed = new URL(value);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:';
          } catch {
            return false;
          }
        },
        { message: 'Profile image URL must use http or https protocol' }
      )
      .nullable()
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one profile field to update',
  });

export const submitVerificationSchema = z.object({
  studentId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9][A-Z0-9/_-]{2,31}$/,
      'Student ID must be 3-32 characters (letters, numbers, -, _, /)'
    ),
  department: z
    .string()
    .trim()
    .min(2, 'Department is required')
    .max(120, 'Department must not exceed 120 characters'),
  academicYear: z.enum(ACADEMIC_YEARS, {
    errorMap: () => ({ message: 'Select a valid academic year' }),
  }),
});
