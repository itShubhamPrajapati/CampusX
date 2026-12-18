import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import { validateEnvConfig } from '../src/config/env.js';
import { College } from '../src/models/College.js';
import { ConsentRecord } from '../src/models/ConsentRecord.js';
import { EmailOTP } from '../src/models/EmailOTP.js';
import { PasswordResetToken } from '../src/models/PasswordResetToken.js';
import { User } from '../src/models/User.js';
import { createMailService, mailService } from '../src/services/mail/mail.service.js';

let mongoServer;

const VALID_STAGING_ENV = {
  NODE_ENV: 'production',
  APP_ENV: 'staging',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/campusx_staging',
  CLIENT_URL: 'https://campusx-frontend.example.com',
  JWT_ACCESS_SECRET: 'K9xP#mV2qL7zR4wN8cB6tY1hJ5fD3gS9X!',
  OTP_PEPPER: 'Q8mW4zK2vB9xN6pR3tL7yH5!',
  STUDENT_AUTH_PROVIDER: 'firebase',
  FIREBASE_PROJECT_ID: 'campusx-staging-test',
  FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@campusx-staging-test.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nTESTKEYDATA\\n-----END PRIVATE KEY-----\\n',
  COOKIE_SECURE: 'true',
  COOKIE_SAME_SITE: 'none',
  IMAGE_STORAGE_PROVIDER: 'cloudinary',
  CLOUDINARY_CLOUD_NAME: 'demo-cloud',
  CLOUDINARY_API_KEY: 'demo-key',
  CLOUDINARY_API_SECRET: 'demo-secret',
  PAYMENT_PROVIDER: 'razorpay',
  RAZORPAY_MODE: 'test',
  RAZORPAY_KEY_ID: 'rzp_test_stage_001',
  RAZORPAY_KEY_SECRET: 'rzp_test_secret_001',
  RAZORPAY_WEBHOOK_SECRET: 'rzp_whsec_001',
  EMAIL_PROVIDER: 'resend',
  EMAIL_FROM: 'CampusX <no-reply@campusx.ac.in>',
  RESEND_API_KEY: 're_test_valid_api_key_9988',
};

describe('Production Email Delivery (Resend HTTPS), OTP Security & Log Safety Suite', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  beforeEach(async () => {
    process.env.ALLOW_MANUAL_COLLEGE_VERIFICATION = 'true';
    await Promise.all([
      College.deleteMany({}),
      User.deleteMany({}),
      EmailOTP.deleteMany({}),
      ConsentRecord.deleteMany({}),
      PasswordResetToken.deleteMany({}),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('1. delivers verification & password reset emails cleanly via Resend HTTPS API on provider 2xx acceptance', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 're_msg_123456' }),
    });

    const service = createMailService({
      getConfig: () => validateEnvConfig(VALID_STAGING_ENV),
      getFetch: () => fetchMock,
    });

    const result = await service.sendVerificationEmail({
      to: 'student@campus.ac.in',
      fullName: 'Riya Sharma',
      otp: '482913',
      requestId: 'req-001',
    });

    expect(result).toEqual({
      delivered: true,
      provider: 'resend',
      mode: 'resend',
      messageId: 're_msg_123456',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, reqInit] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(reqInit.method).toBe('POST');
    expect(reqInit.headers.Authorization).toBe('Bearer re_test_valid_api_key_9988');
    const body = JSON.parse(reqInit.body);
    expect(body.from).toBe('CampusX <no-reply@campusx.ac.in>');
    expect(body.to).toEqual(['student@campus.ac.in']);
    expect(body.text).toContain('482913');
    expect(body.text).toContain('5 minutes');
    expect(body.text).toContain('used once');
    expect(body.html).toContain('482913');
  });

  it('2. rejects cleanly without false success when Resend API rejects delivery (4xx/5xx)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ name: 'validation_error', message: 'Domain not verified' }),
    });

    const service = createMailService({
      getConfig: () => validateEnvConfig(VALID_STAGING_ENV),
      getFetch: () => fetchMock,
    });

    await expect(
      service.sendVerificationEmail({
        to: 'student@campus.ac.in',
        fullName: 'Riya Sharma',
        otp: '123456',
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: 'EMAIL_DELIVERY_FAILED',
    });
  });

  it('3. aborts and fails safely with 504 on Resend HTTPS request timeout', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn((_url, init) => {
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          const timeoutErr = new DOMException('Timed out', 'TimeoutError');
          reject(timeoutErr);
        });
      });
    });

    const service = createMailService({
      getConfig: () =>
        validateEnvConfig({
          ...VALID_STAGING_ENV,
          EMAIL_REQUEST_TIMEOUT_MS: '1500',
        }),
      getFetch: () => fetchMock,
    });

    const sendPromise = service.sendVerificationEmail({
      to: 'student@campus.ac.in',
      fullName: 'Riya Sharma',
      otp: '654321',
    });
    const assertion = expect(sendPromise).rejects.toMatchObject({
      statusCode: 504,
      code: 'EMAIL_DELIVERY_FAILED',
    });

    await vi.advanceTimersByTimeAsync(1600);
    await assertion;
    vi.useRealTimers();
  });

  it('4. rejects missing production/staging RESEND_API_KEY and EMAIL_FROM at startup and runtime', async () => {
    expect(() =>
      validateEnvConfig({
        ...VALID_STAGING_ENV,
        RESEND_API_KEY: '',
      })
    ).toThrow(/RESEND_API_KEY is required/);

    expect(() =>
      validateEnvConfig({
        ...VALID_STAGING_ENV,
        EMAIL_FROM: '',
      })
    ).toThrow(/EMAIL_FROM is required/);

    expect(() =>
      validateEnvConfig({
        ...VALID_STAGING_ENV,
        APP_ENV: 'production',
        PAYMENT_PROVIDER: 'disabled',
        RAZORPAY_MODE: undefined,
        RESEND_API_KEY: '',
      })
    ).toThrow(/RESEND_API_KEY is required/);

    const serviceMissingKey = createMailService({
      getConfig: () => ({
        NODE_ENV: 'production',
        APP_ENV: 'production',
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: '',
        EMAIL_FROM: 'CampusX <no-reply@campusx.ac.in>',
      }),
    });

    await expect(
      serviceMissingKey.sendVerificationEmail({
        to: 'student@campus.ac.in',
        fullName: 'Riya Sharma',
        otp: '112233',
      })
    ).rejects.toMatchObject({
      statusCode: 500,
      code: 'MAIL_CONFIG_ERROR',
    });
  });

  it('5. forbids console email transport in staging/production, allows disabled email with Firebase student auth, and never falls back to console logging', async () => {
    for (const tier of ['staging', 'production']) {
      expect(() =>
        validateEnvConfig({
          ...VALID_STAGING_ENV,
          APP_ENV: tier,
          PAYMENT_PROVIDER: tier === 'staging' ? 'razorpay' : 'disabled',
          RAZORPAY_MODE: tier === 'staging' ? 'test' : undefined,
          EMAIL_PROVIDER: 'console',
        })
      ).toThrow(/Console email delivery is forbidden/);

      expect(() =>
        validateEnvConfig({
          ...VALID_STAGING_ENV,
          APP_ENV: tier,
          PAYMENT_PROVIDER: tier === 'staging' ? 'razorpay' : 'disabled',
          RAZORPAY_MODE: tier === 'staging' ? 'test' : undefined,
          MAIL_MODE: 'console',
          ALLOW_CONSOLE_EMAIL: 'true',
        })
      ).toThrow(/forbidden/);

      const disabledFirebaseConfig = validateEnvConfig({
        ...VALID_STAGING_ENV,
        APP_ENV: tier,
        PAYMENT_PROVIDER: tier === 'staging' ? 'razorpay' : 'disabled',
        RAZORPAY_MODE: tier === 'staging' ? 'test' : undefined,
        STUDENT_AUTH_PROVIDER: 'firebase',
        EMAIL_PROVIDER: 'disabled',
        EMAIL_FROM: '',
        RESEND_API_KEY: '',
      });
      expect(disabledFirebaseConfig.EMAIL_PROVIDER).toBe('disabled');
      expect(disabledFirebaseConfig.STUDENT_AUTH_PROVIDER).toBe('firebase');

      expect(() =>
        validateEnvConfig({
          ...VALID_STAGING_ENV,
          APP_ENV: tier,
          PAYMENT_PROVIDER: tier === 'staging' ? 'razorpay' : 'disabled',
          RAZORPAY_MODE: tier === 'staging' ? 'test' : undefined,
          STUDENT_AUTH_PROVIDER: 'legacy',
          EMAIL_PROVIDER: 'disabled',
          EMAIL_FROM: '',
          RESEND_API_KEY: '',
        })
      ).toThrow(/STUDENT_AUTH_PROVIDER=firebase is required/);

      const runtimeConsoleService = createMailService({
        getConfig: () => ({
          NODE_ENV: 'production',
          APP_ENV: tier,
          EMAIL_PROVIDER: 'console',
          ALLOW_CONSOLE_EMAIL: true,
        }),
      });

      await expect(
        runtimeConsoleService.sendMail({
          to: 'student@campus.ac.in',
          subject: 'Test',
          text: 'Secret 123456',
          html: '<p>Secret 123456</p>',
        })
      ).rejects.toMatchObject({
        statusCode: 500,
        code: 'MAIL_CONFIG_ERROR',
      });

      const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const disabledRuntimeService = createMailService({
        getConfig: () => disabledFirebaseConfig,
      });

      await expect(
        disabledRuntimeService.sendPasswordResetEmail({
          to: 'admin@campus.ac.in',
          fullName: 'Admin User',
          resetUrl: 'https://campusx.example.com/reset-password?token=secret-token-xyz',
        })
      ).rejects.toMatchObject({
        statusCode: 500,
        code: 'MAIL_CONFIG_ERROR',
      });

      const consoleOutput = [...infoSpy.mock.calls.flat(), ...warnSpy.mock.calls.flat()].join('\n');
      expect(consoleOutput).not.toContain('secret-token-xyz');
      expect(consoleOutput).not.toContain('admin@campus.ac.in');
      expect(consoleOutput).not.toContain('CAMPUSX MAIL');
      infoSpy.mockRestore();
      warnSpy.mockRestore();
    }

    // Local development rejects console unless ALLOW_CONSOLE_EMAIL=true is explicitly set
    expect(() =>
      validateEnvConfig({
        NODE_ENV: 'development',
        APP_ENV: 'development',
        EMAIL_PROVIDER: 'console',
      })
    ).toThrow(/ALLOW_CONSOLE_EMAIL=true/);

    const localOptIn = validateEnvConfig({
      NODE_ENV: 'development',
      APP_ENV: 'development',
      EMAIL_PROVIDER: 'console',
      ALLOW_CONSOLE_EMAIL: 'true',
    });
    expect(localOptIn.EMAIL_PROVIDER).toBe('console');
  });

  it('6 & 7 & 8 & 9 & 10 & 11. prevents OTP leaks in logs/responses and enforces 6-digit verification, 5-min expiry, single-use, and resend cooldown', async () => {
    const sentPayloads = [];
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const fetchMock = vi.fn(async (_url, reqInit) => {
      sentPayloads.push(JSON.parse(reqInit.body));
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: `re_msg_${sentPayloads.length}` }),
      };
    });

    const resendService = createMailService({
      getConfig: () => validateEnvConfig(VALID_STAGING_ENV),
      getFetch: () => fetchMock,
    });

    vi.spyOn(mailService, 'sendVerificationEmail').mockImplementation((args) =>
      resendService.sendVerificationEmail(args)
    );

    await College.create({
      name: 'Verified Engineering College',
      emailDomains: ['college.edu.in'],
      status: 'ACTIVE',
    });

    const regRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Ananya Verma',
      email: 'ananya@college.edu.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
    });
    expect(regRes.status).toBe(201);
    expect(sentPayloads).toHaveLength(1);

    const otpMatch = sentPayloads[0].text.match(/\b(\d{6})\b/);
    expect(otpMatch).not.toBeNull();
    const issuedOtp = otpMatch[1];

    // 7. OTP is never exposed in API responses
    expect(JSON.stringify(regRes.body)).not.toContain(issuedOtp);
    expect(JSON.stringify(regRes.body)).not.toContain('otpHash');

    // 6. OTP, API key, email body, and full email are never logged
    const allLogs = [
      ...infoSpy.mock.calls.flat(),
      ...warnSpy.mock.calls.flat(),
      ...errorSpy.mock.calls.flat(),
    ].join('\n');
    expect(allLogs).not.toContain(issuedOtp);
    expect(allLogs).not.toContain('re_test_valid_api_key_9988');
    expect(allLogs).not.toContain('ananya@college.edu.in');
    expect(allLogs).not.toContain('DEVELOPMENT ONLY');

    // 11. Server-side resend cooldown blocks immediate resend
    const earlyResend = await request(app).post('/api/v1/auth/resend-verification').send({
      email: 'ananya@college.edu.in',
    });
    expect(earlyResend.status).toBe(429);
    expect(earlyResend.body.code).toBe('OTP_RESEND_COOLDOWN');
    expect(JSON.stringify(earlyResend.body)).not.toContain(issuedOtp);

    // Move OTP createdAt back >60s to test resend, invalidation of previous OTP, and expiry
    const firstOtpRecord = await EmailOTP.findOne({ email: 'ananya@college.edu.in' });
    firstOtpRecord.createdAt = new Date(Date.now() - 65 * 1000);
    await firstOtpRecord.save();

    const allowedResend = await request(app).post('/api/v1/auth/resend-verification').send({
      email: 'ananya@college.edu.in',
    });
    expect(allowedResend.status).toBe(200);
    expect(sentPayloads).toHaveLength(2);
    const secondOtp = sentPayloads[1].text.match(/\b(\d{6})\b/)[1];
    expect(JSON.stringify(allowedResend.body)).not.toContain(secondOtp);

    // Previous OTP invalidated by resend -> rejected
    const oldOtpAttempt = await request(app).post('/api/v1/auth/verify-email').send({
      email: 'ananya@college.edu.in',
      otp: issuedOtp,
    });
    if (issuedOtp !== secondOtp) {
      expect(oldOtpAttempt.status).toBe(400);
    }

    // 9. Expired 5-minute OTP rejected
    const activeOtpRecord = await EmailOTP.findOne({
      email: 'ananya@college.edu.in',
      invalidatedAt: null,
      consumedAt: null,
    });
    activeOtpRecord.expiresAt = new Date(Date.now() - 1000);
    await activeOtpRecord.save();

    const expiredAttempt = await request(app).post('/api/v1/auth/verify-email').send({
      email: 'ananya@college.edu.in',
      otp: secondOtp,
    });
    expect(expiredAttempt.status).toBe(400);
    expect(expiredAttempt.body.code).toBe('OTP_EXPIRED');

    // Restore valid future expiry and verify successfully (8)
    activeOtpRecord.expiresAt = new Date(Date.now() + 4 * 60 * 1000);
    await activeOtpRecord.save();

    const verifySuccess = await request(app).post('/api/v1/auth/verify-email').send({
      email: 'ananya@college.edu.in',
      otp: secondOtp,
    });
    expect(verifySuccess.status).toBe(200);
    expect(verifySuccess.body.data.user.isEmailVerified).toBe(true);
    expect(JSON.stringify(verifySuccess.body)).not.toContain(secondOtp);

    // 10. OTP consumedAt is set and cannot be reused if unverified state is checked
    const consumedRecord = await EmailOTP.findById(activeOtpRecord._id);
    expect(consumedRecord.consumedAt).not.toBeNull();
    await User.updateOne({ email: 'ananya@college.edu.in' }, { $set: { emailVerifiedAt: null } });

    const reuseAttempt = await request(app).post('/api/v1/auth/verify-email').send({
      email: 'ananya@college.edu.in',
      otp: secondOtp,
    });
    expect(reuseAttempt.status).toBe(400);
    expect(reuseAttempt.body.code).toBe('INVALID_OR_EXPIRED_OTP');
  });

  it('12 & 13. delivers password reset email via Resend and enforces 15-minute expiry and single-use tokens', async () => {
    const sentPayloads = [];
    const fetchMock = vi.fn(async (_url, reqInit) => {
      sentPayloads.push(JSON.parse(reqInit.body));
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: `re_reset_${sentPayloads.length}` }),
      };
    });

    const resendService = createMailService({
      getConfig: () => validateEnvConfig(VALID_STAGING_ENV),
      getFetch: () => fetchMock,
    });

    vi.spyOn(mailService, 'sendVerificationEmail').mockImplementation((args) =>
      resendService.sendVerificationEmail(args)
    );
    vi.spyOn(mailService, 'sendPasswordResetEmail').mockImplementation((args) =>
      resendService.sendPasswordResetEmail(args)
    );

    const regRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Vikram Mehta',
      email: 'vikram@college.edu.in',
      password: 'OldPassword123',
      confirmPassword: 'OldPassword123',
    });
    expect(regRes.status).toBe(201);

    const forgotRes = await request(app).post('/api/v1/auth/forgot-password').send({
      email: 'vikram@college.edu.in',
    });
    expect(forgotRes.status).toBe(200);
    expect(sentPayloads).toHaveLength(2);

    const resetBody = sentPayloads[1];
    expect(resetBody.text).toContain('15 minutes');
    expect(resetBody.text).toContain('/reset-password?token=');
    const tokenMatch = resetBody.text.match(/token=([a-f0-9]+)/i);
    expect(tokenMatch).not.toBeNull();
    const rawToken = tokenMatch[1];
    expect(JSON.stringify(forgotRes.body)).not.toContain(rawToken);

    // Expired token rejected
    const storedToken = await PasswordResetToken.findOne({});
    expect(storedToken).not.toBeNull();
    storedToken.expiresAt = new Date(Date.now() - 1000);
    await storedToken.save();

    const expiredReset = await request(app).post('/api/v1/auth/reset-password').send({
      token: rawToken,
      password: 'NewStrongPassword123',
      confirmPassword: 'NewStrongPassword123',
    });
    expect(expiredReset.status).toBe(400);
    expect(expiredReset.body.code).toBe('INVALID_OR_EXPIRED_RESET_TOKEN');

    // Valid future token succeeds once, then single-use blocks reuse
    storedToken.expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await storedToken.save();

    const okReset = await request(app).post('/api/v1/auth/reset-password').send({
      token: rawToken,
      password: 'NewStrongPassword123',
      confirmPassword: 'NewStrongPassword123',
    });
    expect(okReset.status).toBe(200);

    const reuseReset = await request(app).post('/api/v1/auth/reset-password').send({
      token: rawToken,
      password: 'AnotherPassword123',
      confirmPassword: 'AnotherPassword123',
    });
    expect(reuseReset.status).toBe(400);
    expect(reuseReset.body.code).toBe('INVALID_OR_EXPIRED_RESET_TOKEN');
  });

  it('14. provider failure never marks email delivered and rolls back user, OTP, consent, and reset token', async () => {
    const failingFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ name: 'application_error', message: 'Upstream failure' }),
    });
    const resendService = createMailService({
      getConfig: () => validateEnvConfig(VALID_STAGING_ENV),
      getFetch: () => failingFetch,
    });

    const verifySpy = vi
      .spyOn(mailService, 'sendVerificationEmail')
      .mockImplementation((args) => resendService.sendVerificationEmail(args));

    const failedReg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Failed Mail Student',
      email: 'failedmail@college.edu.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
    });
    expect(failedReg.status).toBe(502);
    expect(failedReg.body.code).toBe('EMAIL_DELIVERY_FAILED');
    expect(await User.countDocuments({ email: 'failedmail@college.edu.in' })).toBe(0);
    expect(await EmailOTP.countDocuments({ email: 'failedmail@college.edu.in' })).toBe(0);
    expect(await ConsentRecord.countDocuments({})).toBe(0);

    // Succeed once on registration, then fail on resend & forgot-password
    verifySpy.mockResolvedValueOnce({ delivered: true, mode: 'resend', messageId: 'ok-1' });
    const okReg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Retry Student',
      email: 'retrystudent@college.edu.in',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
    });
    expect(okReg.status).toBe(201);

    await EmailOTP.updateMany(
      { email: 'retrystudent@college.edu.in' },
      { $set: { createdAt: new Date(Date.now() - 65 * 1000) } }
    );

    const failedResend = await request(app).post('/api/v1/auth/resend-verification').send({
      email: 'retrystudent@college.edu.in',
    });
    expect(failedResend.status).toBe(502);
    expect(failedResend.body.code).toBe('EMAIL_DELIVERY_FAILED');
    expect(await EmailOTP.countDocuments({ email: 'retrystudent@college.edu.in' })).toBe(1);

    vi.spyOn(mailService, 'sendPasswordResetEmail').mockImplementation((args) =>
      resendService.sendPasswordResetEmail(args)
    );
    const failedForgot = await request(app).post('/api/v1/auth/forgot-password').send({
      email: 'retrystudent@college.edu.in',
    });
    expect(failedForgot.status).toBe(502);
    expect(failedForgot.body.code).toBe('EMAIL_DELIVERY_FAILED');
    expect(await PasswordResetToken.countDocuments({})).toBe(0);
  });
});
