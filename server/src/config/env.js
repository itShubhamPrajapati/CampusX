import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const WEAK_SECRET_PATTERNS = [
  'secret',
  'changeme',
  'password',
  'default',
  '123456',
  'campusx-secret',
  'jwt-secret',
  'dev-secret',
  'your_api_key',
  'replace_me',
];

function isWeakSecret(value) {
  const normalized = value.trim().toLowerCase();
  return WEAK_SECRET_PATTERNS.some((pattern) => normalized === pattern || normalized.includes(pattern));
}

function extractSenderEmail(sender) {
  const trimmed = String(sender || '').trim();
  if (!trimmed) return '';
  const angleMatch = trimmed.match(/^[^<>]*<\s*([^<>]+)\s*>$/);
  return (angleMatch ? angleMatch[1] : trimmed).trim().toLowerCase();
}

function isValidEmailSender(sender) {
  const email = extractSenderEmail(sender);
  if (!email) return false;
  return z.string().email().safeParse(email).success;
}

function isPlaceholderEmailDomain(sender) {
  const email = extractSenderEmail(sender);
  const domain = email.split('@')[1] || '';
  return domain === 'localhost' || domain.endsWith('.local') || domain.endsWith('.invalid');
}

function resolveEffectiveEmailProvider(data) {
  const explicit = data.EMAIL_PROVIDER || data.MAIL_MODE || null;
  if (explicit) {
    return explicit;
  }

  const isHosted =
    data.APP_ENV === 'staging' || data.APP_ENV === 'production' || data.NODE_ENV === 'production';
  const effectiveStudentAuthProvider =
    data.STUDENT_AUTH_PROVIDER || (data.NODE_ENV === 'test' ? 'legacy' : 'firebase');

  if (isHosted) {
    if (effectiveStudentAuthProvider === 'firebase' && !data.RESEND_API_KEY) {
      return 'disabled';
    }
    return 'resend';
  }
  if (data.NODE_ENV === 'test') {
    return 'console';
  }
  return 'disabled';
}

const booleanStringSchema = (defaultVal) =>
  z
    .enum(['true', 'false'])
    .optional()
    .default(defaultVal)
    .transform((val) => val === 'true');

const optionalPortSchema = z.preprocess(
  (value) => (value === '' || value === undefined ? undefined : value),
  z.coerce.number().int().min(1).max(65535).optional()
);

function buildEnvSchema(defaultMockPayments, defaultPaymentProvider, defaultRazorpayMode, defaultAppEnv) {
  return z
    .object({
      PORT: z.coerce.number().int().min(1).max(65535).default(5000),
      NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
      APP_ENV: z.enum(['development', 'staging', 'production']).default(defaultAppEnv),
      LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).optional(),
    MONGODB_URI: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine(
        (value) =>
          value === '' || value.startsWith('mongodb://') || value.startsWith('mongodb+srv://'),
        {
          message: 'MONGODB_URI must start with mongodb:// or mongodb+srv:// when provided',
        }
      ),
    CLIENT_URL: z.string().trim().min(1).default('http://localhost:5173'),

    STUDENT_AUTH_PROVIDER: z.enum(['firebase', 'legacy']).optional(),
    FIREBASE_PROJECT_ID: z.string().trim().optional().default(''),
    FIREBASE_CLIENT_EMAIL: z.string().trim().optional().default(''),
    FIREBASE_PRIVATE_KEY: z.string().trim().optional().default(''),
    FIREBASE_CHECK_REVOKED: booleanStringSchema('true'),
    FIREBASE_AUTH_EMULATOR_HOST: z.string().trim().optional().default(''),

    JWT_ACCESS_SECRET: z.string().trim().optional().default(''),
    JWT_ACCESS_EXPIRES_IN: z.string().trim().min(2).default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),

    OTP_PEPPER: z.string().trim().optional().default(''),
    OTP_TTL_MINUTES: z.coerce.number().int().min(1).max(30).default(5),
    OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().min(10).max(300).default(60),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),
    PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(60).default(15),

    EMAIL_PROVIDER: z.enum(['console', 'resend', 'smtp', 'disabled']).optional(),
    EMAIL_FROM: z.string().trim().optional().default(''),
    RESEND_API_KEY: z.string().trim().optional().default(''),
    EMAIL_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(10000),
    ALLOW_CONSOLE_EMAIL: booleanStringSchema('false'),
    MAIL_MODE: z.enum(['console', 'smtp']).optional(),
    MAIL_FROM: z.string().trim().optional().default(''),
    SMTP_HOST: z.string().trim().optional().default(''),
    SMTP_PORT: optionalPortSchema,
    SMTP_USER: z.string().trim().optional().default(''),
    SMTP_PASS: z.string().trim().optional().default(''),

    COOKIE_SECURE: booleanStringSchema('false'),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

    DEMO_COLLEGE_NAME: z.string().trim().optional().default(''),
    DEMO_COLLEGE_EMAIL_DOMAINS: z.string().trim().optional().default(''),
    ALLOW_MANUAL_COLLEGE_VERIFICATION: booleanStringSchema('true'),

    SEED_ADMIN_NAME: z.string().trim().optional().default(''),
    SEED_ADMIN_EMAIL: z.string().trim().optional().default(''),
    SEED_ADMIN_PASSWORD: z.string().trim().optional().default(''),

    IMAGE_STORAGE_PROVIDER: z.enum(['local', 'cloudinary']).default('local'),
    MAX_IMAGE_SIZE_MB: z.coerce.number().int().min(1).max(10).default(5),
    CLOUDINARY_CLOUD_NAME: z.string().trim().optional().default(''),
    CLOUDINARY_API_KEY: z.string().trim().optional().default(''),
    CLOUDINARY_API_SECRET: z.string().trim().optional().default(''),

    PRIVATE_STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
    PRIVATE_S3_BUCKET: z.string().trim().optional().default(''),
    PRIVATE_S3_REGION: z.string().trim().optional().default('auto'),
    PRIVATE_S3_ENDPOINT: z.string().trim().optional().default(''),
    PRIVATE_S3_ACCESS_KEY_ID: z.string().trim().optional().default(''),
    PRIVATE_S3_SECRET_ACCESS_KEY: z.string().trim().optional().default(''),
    PRIVATE_S3_FORCE_PATH_STYLE: booleanStringSchema('false'),
    PRIVATE_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(300).default(120),

    MFA_ENCRYPTION_KEY: z.string().trim().optional().default(''),

    BOOKING_REQUEST_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    ACCEPTED_BOOKING_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    DEFAULT_CAMPUS_TIMEZONE: z.string().trim().min(1).default('Asia/Kolkata'),

    MOCK_PAYMENTS_ENABLED: booleanStringSchema(defaultMockPayments),
    ALLOW_MOCK_PAYMENTS_IN_STAGING: booleanStringSchema('false'),
    PAYMENT_PROVIDER: z.enum(['mock', 'razorpay', 'disabled']).optional().default(defaultPaymentProvider),
    RAZORPAY_MODE: z.enum(['test']).optional().default(defaultRazorpayMode),
    RAZORPAY_KEY_ID: z.string().trim().optional().default(''),
    RAZORPAY_KEY_SECRET: z.string().trim().optional().default(''),
    RAZORPAY_WEBHOOK_SECRET: z.string().trim().optional().default(''),
    RAZORPAY_CURRENCY: z.enum(['INR']).default('INR'),
    QR_HANDOVER_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
    MANUAL_HANDOVER_TTL_MINUTES: z.coerce.number().int().min(1).max(30).default(5),
    MAX_DISPUTE_EVIDENCE_IMAGES: z.coerce.number().int().min(1).max(5).default(3),
    MAX_DISPUTE_EVIDENCE_IMAGE_SIZE_MB: z.coerce.number().int().min(1).max(10).default(5),

    SERVICE_ORDER_REQUEST_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    SERVICE_ORDER_PAYMENT_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    SERVICE_MAX_PRICE_PAISE: z.coerce.number().int().min(10000).max(50000000).default(5000000),
    MAX_SERVICE_ORDER_FILES: z.coerce.number().int().min(1).max(10).default(5),
    MAX_SERVICE_ORDER_FILE_SIZE_MB: z.coerce.number().int().min(1).max(50).default(20),

    SOCKET_MESSAGE_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(5).max(300).default(30),
    REVIEW_EDIT_WINDOW_MINUTES: z.coerce.number().int().min(0).max(1440).default(15),

    // India DPDP Act 2023 + Rules 2025 configuration & feature flags
    DPDP_DPO_NAME: z.string().trim().min(2).max(120).default('CampusX Privacy & Grievance Officer'),
    DPDP_DPO_EMAIL: z.string().trim().email().default('privacy@campusx.local'),
    DPDP_GRIEVANCE_SLA_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    DPDP_RIGHTS_SLA_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    DPDP_BREACH_DPBI_HOURS: z.coerce.number().int().min(1).max(72).default(72),
    DPDP_SECURITY_LOG_RETENTION_DAYS: z.coerce.number().int().min(365).max(3650).default(365),
    DPDP_INACTIVITY_ERASURE_DAYS: z.coerce.number().int().min(90).max(3650).default(1095),
    DPDP_ERASURE_PRE_NOTICE_HOURS: z.coerce.number().int().min(24).max(168).default(48),
    DPDP_CHILDREN_MODE_ENABLED: booleanStringSchema('false'),
    DPDP_ALLOW_UNDER_18_REGISTRATION: booleanStringSchema('false'),
    DPDP_REQUIRE_SIGNUP_PRIVACY: booleanStringSchema(
      defaultAppEnv === 'development' ? 'false' : 'true'
    ),
    DPDP_CONSENT_MANAGER_INTEGRATION_ENABLED: booleanStringSchema('false'),
    DPDP_REGIONAL_LANGUAGE_UI_ENABLED: booleanStringSchema('false'),
    DPDP_AUTO_RETENTION_JOB_ENABLED: booleanStringSchema('false'),
  })
  .superRefine((data, ctx) => {
    if (data.JWT_ACCESS_SECRET) {
      if (data.JWT_ACCESS_SECRET.length < 32 || isWeakSecret(data.JWT_ACCESS_SECRET)) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET must be at least 32 characters and not a weak default value',
        });
      }
    }

    if (data.OTP_PEPPER) {
      if (data.OTP_PEPPER.length < 16 || isWeakSecret(data.OTP_PEPPER)) {
        ctx.addIssue({
          code: 'custom',
          path: ['OTP_PEPPER'],
          message: 'OTP_PEPPER must be at least 16 characters and not a weak default value',
        });
      }
    }

    const effectiveStudentAuthProvider =
      data.STUDENT_AUTH_PROVIDER || (data.NODE_ENV === 'test' ? 'legacy' : 'firebase');
    const effectiveEmailProvider = resolveEffectiveEmailProvider(data);
    const effectiveEmailFrom = (data.EMAIL_FROM || data.MAIL_FROM || '').trim();
    const isHostedEnv =
      data.APP_ENV === 'staging' || data.APP_ENV === 'production' || data.NODE_ENV === 'production';

    if (isHostedEnv) {
      if (effectiveEmailProvider === 'console') {
        ctx.addIssue({
          code: 'custom',
          path: ['EMAIL_PROVIDER'],
          message: `Console email delivery is forbidden in ${data.APP_ENV}; configure EMAIL_PROVIDER=disabled (when STUDENT_AUTH_PROVIDER=firebase) or EMAIL_PROVIDER=resend with RESEND_API_KEY and EMAIL_FROM`,
        });
      } else if (effectiveEmailProvider === 'disabled' && effectiveStudentAuthProvider !== 'firebase') {
        ctx.addIssue({
          code: 'custom',
          path: ['EMAIL_PROVIDER'],
          message: `Disabled email delivery in ${data.APP_ENV} requires STUDENT_AUTH_PROVIDER=firebase, or configure EMAIL_PROVIDER=resend with RESEND_API_KEY and EMAIL_FROM`,
        });
      }
      if (data.ALLOW_CONSOLE_EMAIL) {
        ctx.addIssue({
          code: 'custom',
          path: ['ALLOW_CONSOLE_EMAIL'],
          message: `ALLOW_CONSOLE_EMAIL=true is forbidden in ${data.APP_ENV}`,
        });
      }
    } else if (data.NODE_ENV === 'development' && effectiveEmailProvider === 'console' && !data.ALLOW_CONSOLE_EMAIL) {
      ctx.addIssue({
        code: 'custom',
        path: ['ALLOW_CONSOLE_EMAIL'],
        message: 'Local console mail testing must be explicitly enabled with ALLOW_CONSOLE_EMAIL=true',
      });
    }

    if (effectiveEmailProvider === 'resend') {
      if (!data.RESEND_API_KEY) {
        ctx.addIssue({
          code: 'custom',
          path: ['RESEND_API_KEY'],
          message: 'RESEND_API_KEY is required when EMAIL_PROVIDER is resend',
        });
      } else if (
        !data.RESEND_API_KEY.startsWith('re_') ||
        data.RESEND_API_KEY.length < 12 ||
        isWeakSecret(data.RESEND_API_KEY)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['RESEND_API_KEY'],
          message: 'RESEND_API_KEY must be a valid non-placeholder Resend API key starting with re_',
        });
      }

      if (!effectiveEmailFrom) {
        ctx.addIssue({
          code: 'custom',
          path: ['EMAIL_FROM'],
          message: 'EMAIL_FROM is required when EMAIL_PROVIDER is resend',
        });
      } else if (!isValidEmailSender(effectiveEmailFrom)) {
        ctx.addIssue({
          code: 'custom',
          path: ['EMAIL_FROM'],
          message: 'EMAIL_FROM must be a valid email address or "Name <email@domain>"',
        });
      } else if (isHostedEnv && isPlaceholderEmailDomain(effectiveEmailFrom)) {
        ctx.addIssue({
          code: 'custom',
          path: ['EMAIL_FROM'],
          message: 'EMAIL_FROM must use a verified public domain (placeholder .local/.invalid/localhost addresses are forbidden)',
        });
      }
    }

    if (effectiveEmailProvider === 'smtp') {
      if (!effectiveEmailFrom || !isValidEmailSender(effectiveEmailFrom)) {
        ctx.addIssue({
          code: 'custom',
          path: ['EMAIL_FROM'],
          message: 'EMAIL_FROM (or MAIL_FROM) must be a valid sender email when EMAIL_PROVIDER is smtp',
        });
      }
      const requiredSmtp = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'];
      for (const field of requiredSmtp) {
        if (!data[field]) {
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: `${field} is required when EMAIL_PROVIDER is smtp`,
          });
        }
      }
    }

    if (isHostedEnv) {
      if (effectiveStudentAuthProvider !== 'firebase') {
        ctx.addIssue({
          code: 'custom',
          path: ['STUDENT_AUTH_PROVIDER'],
          message: `STUDENT_AUTH_PROVIDER=firebase is required in ${data.APP_ENV}`,
        });
      }
      if (data.FIREBASE_AUTH_EMULATOR_HOST) {
        ctx.addIssue({
          code: 'custom',
          path: ['FIREBASE_AUTH_EMULATOR_HOST'],
          message: `FIREBASE_AUTH_EMULATOR_HOST is forbidden in ${data.APP_ENV}`,
        });
      }
      const requiredFirebase = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'];
      for (const field of requiredFirebase) {
        if (!data[field]) {
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: `${field} is required in ${data.APP_ENV}`,
          });
        }
      }
    }

    if (data.FIREBASE_PRIVATE_KEY) {
      const normalizedKey = data.FIREBASE_PRIVATE_KEY.replace(/^"|"$/g, '').replace(/\\n/g, '\n');
      if (!normalizedKey.includes('BEGIN PRIVATE KEY') && !normalizedKey.includes('BEGIN RSA PRIVATE KEY')) {
        ctx.addIssue({
          code: 'custom',
          path: ['FIREBASE_PRIVATE_KEY'],
          message: 'FIREBASE_PRIVATE_KEY must be a valid PEM private key',
        });
      }
    }

    if (data.NODE_ENV === 'production' && data.APP_ENV === 'development') {
      ctx.addIssue({
        code: 'custom',
        path: ['APP_ENV'],
        message: 'APP_ENV=development is not allowed when NODE_ENV=production; use staging or production',
      });
    }

    if (data.COOKIE_SAME_SITE === 'none' && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE=true is required when COOKIE_SAME_SITE=none for cross-origin staging cookies',
      });
    }

    if (data.APP_ENV === 'staging' || data.APP_ENV === 'production') {
      if (!data.MONGODB_URI) {
        ctx.addIssue({
          code: 'custom',
          path: ['MONGODB_URI'],
          message: `MONGODB_URI is required in ${data.APP_ENV}`,
        });
      }
      const origins = data.CLIENT_URL.split(',')
        .map((o) => o.trim())
        .filter(Boolean);
      if (origins.length === 0 || origins.some((o) => o === '*' || o.includes('*'))) {
        ctx.addIssue({
          code: 'custom',
          path: ['CLIENT_URL'],
          message: `Wildcard CLIENT_URL origins are forbidden with credentialed CORS in ${data.APP_ENV}`,
        });
      } else {
        for (const origin of origins) {
          try {
            const parsedOrigin = new URL(origin);
            if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
              throw new Error('bad protocol');
            }
          } catch {
            ctx.addIssue({
              code: 'custom',
              path: ['CLIENT_URL'],
              message: `CLIENT_URL entries must be valid http/https URLs in ${data.APP_ENV}`,
            });
            break;
          }
        }
      }
      if (!data.JWT_ACCESS_SECRET) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_ACCESS_SECRET'],
          message: `JWT_ACCESS_SECRET is required in ${data.APP_ENV}`,
        });
      }
      if (!data.OTP_PEPPER) {
        ctx.addIssue({
          code: 'custom',
          path: ['OTP_PEPPER'],
          message: `OTP_PEPPER is required in ${data.APP_ENV}`,
        });
      }
      if (data.NODE_ENV === 'production' && !data.COOKIE_SECURE) {
        ctx.addIssue({
          code: 'custom',
          path: ['COOKIE_SECURE'],
          message: `COOKIE_SECURE=true is required when NODE_ENV=production in ${data.APP_ENV}`,
        });
      }
    }

    if (data.APP_ENV === 'staging') {
      if (data.PAYMENT_PROVIDER === 'mock') {
        if (!data.ALLOW_MOCK_PAYMENTS_IN_STAGING || !data.MOCK_PAYMENTS_ENABLED) {
          ctx.addIssue({
            code: 'custom',
            path: ['PAYMENT_PROVIDER'],
            message:
              'PAYMENT_PROVIDER=mock in staging requires both ALLOW_MOCK_PAYMENTS_IN_STAGING=true and MOCK_PAYMENTS_ENABLED=true',
          });
        }
      } else if (data.PAYMENT_PROVIDER !== 'razorpay') {
        ctx.addIssue({
          code: 'custom',
          path: ['PAYMENT_PROVIDER'],
          message: 'Staging requires PAYMENT_PROVIDER=razorpay (test mode) or explicit staging mock fallback',
        });
      }
    }

    if (data.APP_ENV === 'production') {
      if (data.MOCK_PAYMENTS_ENABLED) {
        ctx.addIssue({
          code: 'custom',
          path: ['MOCK_PAYMENTS_ENABLED'],
          message: 'MOCK_PAYMENTS_ENABLED=true is forbidden in production',
        });
      }
      if (data.RAZORPAY_MODE === 'test' || data.PAYMENT_PROVIDER === 'razorpay') {
        ctx.addIssue({
          code: 'custom',
          path: ['RAZORPAY_MODE'],
          message:
            'RAZORPAY_MODE=test is forbidden in production; live Razorpay is not enabled in Phase 10',
        });
      }
      if (data.PAYMENT_PROVIDER === 'mock') {
        ctx.addIssue({
          code: 'custom',
          path: ['PAYMENT_PROVIDER'],
          message: 'PAYMENT_PROVIDER=mock is forbidden in production',
        });
      }
      if (data.IMAGE_STORAGE_PROVIDER === 'local') {
        ctx.addIssue({
          code: 'custom',
          path: ['IMAGE_STORAGE_PROVIDER'],
          message: 'IMAGE_STORAGE_PROVIDER=local is rejected in production; configure cloudinary',
        });
      }
    }

    if (data.PAYMENT_PROVIDER === 'razorpay') {
      if (data.RAZORPAY_MODE !== 'test') {
        ctx.addIssue({
          code: 'custom',
          path: ['RAZORPAY_MODE'],
          message: 'Only RAZORPAY_MODE=test is supported in Phase 9',
        });
      }
      const requiredRazorpay = [
        'RAZORPAY_KEY_ID',
        'RAZORPAY_KEY_SECRET',
        'RAZORPAY_WEBHOOK_SECRET',
      ];
      for (const field of requiredRazorpay) {
        if (!data[field]) {
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: `${field} is required when PAYMENT_PROVIDER is razorpay`,
          });
        }
      }
      if (data.RAZORPAY_KEY_ID && !data.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
        ctx.addIssue({
          code: 'custom',
          path: ['RAZORPAY_KEY_ID'],
          message: 'RAZORPAY_KEY_ID must be a Razorpay Test Mode key starting with rzp_test_',
        });
      }
    }

    if (data.IMAGE_STORAGE_PROVIDER === 'cloudinary') {
      const requiredCloudinary = [
        'CLOUDINARY_CLOUD_NAME',
        'CLOUDINARY_API_KEY',
        'CLOUDINARY_API_SECRET',
      ];
      for (const field of requiredCloudinary) {
        if (!data[field]) {
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: `${field} is required when IMAGE_STORAGE_PROVIDER is cloudinary`,
          });
        }
      }
    }

    if (data.PRIVATE_STORAGE_PROVIDER === 's3') {
      const requiredS3 = [
        'PRIVATE_S3_BUCKET',
        'PRIVATE_S3_ACCESS_KEY_ID',
        'PRIVATE_S3_SECRET_ACCESS_KEY',
      ];
      for (const field of requiredS3) {
        if (!data[field]) {
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: `${field} is required when PRIVATE_STORAGE_PROVIDER is s3`,
          });
        }
      }
      if (data.PRIVATE_S3_ENDPOINT) {
        try {
          const parsed = new URL(data.PRIVATE_S3_ENDPOINT);
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            throw new Error('bad protocol');
          }
        } catch {
          ctx.addIssue({
            code: 'custom',
            path: ['PRIVATE_S3_ENDPOINT'],
            message: 'PRIVATE_S3_ENDPOINT must be a valid http or https URL',
          });
        }
      }
    }
  });
}

export function validateEnvConfig(rawEnv = process.env) {
  const defaultAppEnv =
    rawEnv?.APP_ENV || (rawEnv?.NODE_ENV === 'production' ? 'production' : 'development');
  const isStrictProd = defaultAppEnv === 'production';
  const isStaging = defaultAppEnv === 'staging';
  const defaultMock = isStrictProd || isStaging ? 'false' : 'true';
  const defaultProvider = isStrictProd ? 'disabled' : isStaging ? 'razorpay' : 'mock';
  const defaultRazorpayMode = isStrictProd ? undefined : 'test';
  const schema = buildEnvSchema(
    defaultMock,
    defaultProvider,
    defaultRazorpayMode,
    defaultAppEnv
  );
  const result = schema.safeParse(rawEnv);

  if (!result.success) {
    const formattedIssues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid server environment configuration: ${formattedIssues}`);
  }

  const effectiveEmailProvider = resolveEffectiveEmailProvider(result.data);
  const effectiveEmailFrom = (result.data.EMAIL_FROM || result.data.MAIL_FROM || '').trim();

  return Object.freeze({
    ...result.data,
    STUDENT_AUTH_PROVIDER:
      result.data.STUDENT_AUTH_PROVIDER || (result.data.NODE_ENV === 'test' ? 'legacy' : 'firebase'),
    EMAIL_PROVIDER: effectiveEmailProvider,
    EMAIL_FROM: effectiveEmailFrom,
    MAIL_MODE: effectiveEmailProvider === 'smtp' || effectiveEmailProvider === 'console' ? effectiveEmailProvider : result.data.MAIL_MODE || effectiveEmailProvider,
    MAIL_FROM: effectiveEmailFrom,
    LOG_LEVEL:
      result.data.LOG_LEVEL ||
      (result.data.NODE_ENV === 'production'
        ? 'warn'
        : result.data.NODE_ENV === 'test'
          ? 'error'
          : 'info'),
    ALLOWED_ORIGINS: result.data.CLIENT_URL.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    DEMO_COLLEGE_DOMAIN_LIST: result.data.DEMO_COLLEGE_EMAIL_DOMAINS.split(',')
      .map((domain) => domain.trim().toLowerCase().replace(/^@+/, ''))
      .filter(Boolean),
  });
}

export const env = validateEnvConfig(process.env);
