import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { validateEnvConfig } from '../src/config/env.js';

const BASE_STAGING_ENV = {
  NODE_ENV: 'production',
  APP_ENV: 'staging',
  MONGODB_URI: 'mongodb+srv://demo_user:pass@cluster.mongodb.net/campusx_staging',
  CLIENT_URL: 'https://campusx-staging.vercel.app',
  JWT_ACCESS_SECRET: 'K9xP#mV2qL7zR4wN8cB6tY1hJ5fD3gS9X!',
  OTP_PEPPER: 'Q8mW4zK2vB9xN6pR3tL7yH5!',
  STUDENT_AUTH_PROVIDER: 'firebase',
  FIREBASE_PROJECT_ID: 'campusx-staging-test',
  FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@campusx-staging-test.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nTESTKEYDATA\\n-----END PRIVATE KEY-----\\n',
  EMAIL_PROVIDER: 'resend',
  EMAIL_FROM: 'CampusX <no-reply@campusx.ac.in>',
  RESEND_API_KEY: 're_test_staging_key_12345',
  COOKIE_SECURE: 'true',
  COOKIE_SAME_SITE: 'none',
  IMAGE_STORAGE_PROVIDER: 'cloudinary',
  CLOUDINARY_CLOUD_NAME: 'demo-cloud',
  CLOUDINARY_API_KEY: 'demo-api-key',
  CLOUDINARY_API_SECRET: 'demo-api-secret',
};

describe('Phase 10 Staging vs Production Environment Matrix & Readiness Suite', () => {
  it('enforces the complete APP_ENV x PAYMENT_PROVIDER safety matrix', () => {
    // 1. development + mock -> allowed
    const devMock = validateEnvConfig({
      NODE_ENV: 'development',
      APP_ENV: 'development',
      PAYMENT_PROVIDER: 'mock',
      MOCK_PAYMENTS_ENABLED: 'true',
    });
    expect(devMock.APP_ENV).toBe('development');
    expect(devMock.PAYMENT_PROVIDER).toBe('mock');

    // 2. development + razorpay test -> allowed
    const devRzp = validateEnvConfig({
      NODE_ENV: 'development',
      APP_ENV: 'development',
      PAYMENT_PROVIDER: 'razorpay',
      RAZORPAY_MODE: 'test',
      RAZORPAY_KEY_ID: 'rzp_test_dev_001',
      RAZORPAY_KEY_SECRET: 'rzp_test_secret_dev_001',
      RAZORPAY_WEBHOOK_SECRET: 'rzp_webhook_dev_001',
    });
    expect(devRzp.PAYMENT_PROVIDER).toBe('razorpay');
    expect(devRzp.RAZORPAY_MODE).toBe('test');

    // 3. staging + NODE_ENV=production + razorpay test -> allowed
    const stagingRzp = validateEnvConfig({
      ...BASE_STAGING_ENV,
      PAYMENT_PROVIDER: 'razorpay',
      RAZORPAY_MODE: 'test',
      RAZORPAY_KEY_ID: 'rzp_test_staging_001',
      RAZORPAY_KEY_SECRET: 'rzp_test_secret_staging_001',
      RAZORPAY_WEBHOOK_SECRET: 'rzp_webhook_staging_001',
    });
    expect(stagingRzp.APP_ENV).toBe('staging');
    expect(stagingRzp.NODE_ENV).toBe('production');
    expect(stagingRzp.PAYMENT_PROVIDER).toBe('razorpay');

    // 4. staging + mock WITHOUT explicit staging mock opt-in -> rejected
    expect(() =>
      validateEnvConfig({
        ...BASE_STAGING_ENV,
        PAYMENT_PROVIDER: 'mock',
        MOCK_PAYMENTS_ENABLED: 'true',
      })
    ).toThrow(/ALLOW_MOCK_PAYMENTS_IN_STAGING=true/);

    // 5. staging + mock WITH explicit opt-in -> allowed
    const stagingMock = validateEnvConfig({
      ...BASE_STAGING_ENV,
      PAYMENT_PROVIDER: 'mock',
      MOCK_PAYMENTS_ENABLED: 'true',
      ALLOW_MOCK_PAYMENTS_IN_STAGING: 'true',
    });
    expect(stagingMock.APP_ENV).toBe('staging');
    expect(stagingMock.PAYMENT_PROVIDER).toBe('mock');

    // 6. Cross-origin COOKIE_SAME_SITE=none without COOKIE_SECURE=true -> rejected
    expect(() =>
      validateEnvConfig({
        NODE_ENV: 'development',
        APP_ENV: 'development',
        COOKIE_SAME_SITE: 'none',
        COOKIE_SECURE: 'false',
      })
    ).toThrow(/COOKIE_SECURE=true is required when COOKIE_SAME_SITE=none/);

    // 7. production rejects mock AND razorpay test mode AND live razorpay (not implemented in Phase 10)
    expect(() =>
      validateEnvConfig({
        ...BASE_STAGING_ENV,
        APP_ENV: 'production',
        MAIL_MODE: 'smtp',
        MAIL_FROM: 'no-reply@campusx.ac.in',
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: '587',
        SMTP_USER: 'mailer',
        SMTP_PASS: 'smtp-pass',
        PAYMENT_PROVIDER: 'mock',
        MOCK_PAYMENTS_ENABLED: 'true',
      })
    ).toThrow(/MOCK_PAYMENTS_ENABLED=true is forbidden in production/);

    expect(() =>
      validateEnvConfig({
        ...BASE_STAGING_ENV,
        APP_ENV: 'production',
        MAIL_MODE: 'smtp',
        MAIL_FROM: 'no-reply@campusx.ac.in',
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: '587',
        SMTP_USER: 'mailer',
        SMTP_PASS: 'smtp-pass',
        PAYMENT_PROVIDER: 'razorpay',
        RAZORPAY_MODE: 'test',
        RAZORPAY_KEY_ID: 'rzp_test_prod_forbidden',
        RAZORPAY_KEY_SECRET: 'secret',
        RAZORPAY_WEBHOOK_SECRET: 'webhook',
      })
    ).toThrow(/RAZORPAY_MODE=test is forbidden in production/);

    expect(() =>
      validateEnvConfig({
        ...BASE_STAGING_ENV,
        APP_ENV: 'production',
        PAYMENT_PROVIDER: 'razorpay',
        RAZORPAY_MODE: 'live',
      })
    ).toThrow();
  });

  it('reports non-secret appEnv and paymentProvider on /api/v1/health without leaking secrets', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.appEnv).toBe('development');
    expect(res.body.data.paymentProvider).toBeDefined();
    const rawJson = JSON.stringify(res.body);
    expect(rawJson).not.toContain('JWT_ACCESS_SECRET');
    expect(rawJson).not.toContain('RAZORPAY_KEY_SECRET');
    expect(rawJson).not.toContain('OTP_PEPPER');
  });
});
