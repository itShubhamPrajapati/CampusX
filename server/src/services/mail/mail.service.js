import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { logStructured, maskEmailAddress } from '../../utils/logger.js';
import { buildAccountNotificationTemplate } from './templates/accountNotificationTemplate.js';
import { buildEmailVerificationTemplate } from './templates/emailVerificationTemplate.js';
import { buildPasswordResetTemplate } from './templates/passwordResetTemplate.js';

const RESEND_API_ENDPOINT = 'https://api.resend.com/emails';

let smtpTransporter = null;

function isHostedEnvironment(config) {
  return (
    config.APP_ENV === 'staging' ||
    config.APP_ENV === 'production' ||
    config.NODE_ENV === 'production'
  );
}

function getSmtpTransporter(config = env) {
  if (config !== env) {
    return nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_PORT === 465,
      auth: {
        user: config.SMTP_USER,
        pass: config.SMTP_PASS,
      },
    });
  }

  if (!smtpTransporter) {
    smtpTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }
  return smtpTransporter;
}

function logMailOutcome(level, event, details) {
  logStructured(level, event, {
    provider: details.provider,
    category: details.category || 'transactional',
    requestId: details.requestId || null,
    status: details.status,
    recipientMasked: maskEmailAddress(details.to),
    ...(details.messageId ? { messageId: details.messageId } : {}),
    ...(details.httpStatus ? { httpStatus: details.httpStatus } : {}),
    ...(details.errorCategory ? { errorCategory: details.errorCategory } : {}),
  });
}

async function sendViaResend({
  to,
  subject,
  text,
  html,
  category = 'transactional',
  requestId = null,
  config = env,
  fetchImpl = globalThis.fetch,
}) {
  const apiKey = String(config.RESEND_API_KEY || '').trim();
  const fromAddress = String(config.EMAIL_FROM || config.MAIL_FROM || '').trim();

  if (!apiKey || !fromAddress) {
    logMailOutcome('error', 'email_delivery_failed', {
      provider: 'resend',
      category,
      requestId,
      to,
      status: 'failed',
      errorCategory: 'MAIL_CONFIG_ERROR',
    });
    throw new ApiError(500, 'Transactional email provider is not configured.', 'MAIL_CONFIG_ERROR');
  }

  if (typeof fetchImpl !== 'function') {
    logMailOutcome('error', 'email_delivery_failed', {
      provider: 'resend',
      category,
      requestId,
      to,
      status: 'failed',
      errorCategory: 'FETCH_UNAVAILABLE',
    });
    throw new ApiError(500, 'Email delivery runtime is unavailable.', 'MAIL_CONFIG_ERROR');
  }

  const timeoutMs = Number(config.EMAIL_REQUEST_TIMEOUT_MS) || 10_000;
  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => {
    controller.abort(new DOMException('Email provider request timed out', 'TimeoutError'));
  }, timeoutMs);

  let response;
  try {
    response = await fetchImpl(RESEND_API_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [to],
        subject,
        html,
        text,
      }),
    });
  } catch (error) {
    const isTimeout = error?.name === 'AbortError' || error?.name === 'TimeoutError';
    logMailOutcome('error', 'email_delivery_failed', {
      provider: 'resend',
      category,
      requestId,
      to,
      status: isTimeout ? 'timeout' : 'failed',
      errorCategory: isTimeout ? 'PROVIDER_TIMEOUT' : 'NETWORK_ERROR',
    });
    throw new ApiError(
      isTimeout ? 504 : 502,
      isTimeout
        ? 'Email delivery timed out. Please try again shortly.'
        : 'Unable to send email right now. Please try again later.',
      'EMAIL_DELIVERY_FAILED'
    );
  } finally {
    clearTimeout(timeoutTimer);
  }

  let responsePayload = null;
  try {
    responsePayload = await response.json();
  } catch {
    responsePayload = null;
  }

  if (!response.ok) {
    const rawErrorType =
      typeof responsePayload?.name === 'string' && responsePayload.name.trim()
        ? responsePayload.name.trim().slice(0, 64)
        : `HTTP_${response.status}`;

    logMailOutcome('error', 'email_delivery_failed', {
      provider: 'resend',
      category,
      requestId,
      to,
      status: 'failed',
      httpStatus: response.status,
      errorCategory: rawErrorType,
    });
    throw new ApiError(
      502,
      'Unable to send email right now. Please try again later.',
      'EMAIL_DELIVERY_FAILED'
    );
  }

  const messageId =
    typeof responsePayload?.id === 'string' && responsePayload.id.trim()
      ? responsePayload.id.trim()
      : null;

  if (!messageId) {
    logMailOutcome('error', 'email_delivery_failed', {
      provider: 'resend',
      category,
      requestId,
      to,
      status: 'failed',
      httpStatus: response.status,
      errorCategory: 'INVALID_PROVIDER_RESPONSE',
    });
    throw new ApiError(
      502,
      'Unable to send email right now. Please try again later.',
      'EMAIL_DELIVERY_FAILED'
    );
  }

  logMailOutcome('info', 'email_delivery_sent', {
    provider: 'resend',
    category,
    requestId,
    to,
    status: 'sent',
    messageId,
  });

  return {
    delivered: true,
    provider: 'resend',
    mode: 'resend',
    messageId,
  };
}

export function createMailService({ getConfig = () => env, getFetch = () => globalThis.fetch } = {}) {
  async function sendMail({ to, subject, text, html, category = 'transactional', requestId = null }) {
    const config = getConfig();
    const provider = config.EMAIL_PROVIDER || config.MAIL_MODE || 'disabled';
    const hosted = isHostedEnvironment(config);

    if (provider === 'console') {
      if (hosted) {
        logMailOutcome('error', 'email_delivery_failed', {
          provider: 'console',
          category,
          requestId,
          to,
          status: 'rejected',
          errorCategory: 'CONSOLE_TRANSPORT_FORBIDDEN',
        });
        throw new ApiError(
          500,
          'Console email transport is not permitted in staging or production.',
          'MAIL_CONFIG_ERROR'
        );
      }

      if (config.NODE_ENV === 'test') {
        return { delivered: true, provider: 'console', mode: 'console' };
      }

      if (!config.ALLOW_CONSOLE_EMAIL || config.NODE_ENV !== 'development') {
        throw new ApiError(
          500,
          'Console email transport requires explicit ALLOW_CONSOLE_EMAIL=true in local development.',
          'MAIL_CONFIG_ERROR'
        );
      }

      console.info(
        [
          '',
          '================ [LOCAL DEV ONLY - CAMPUSX MAIL] ================',
          `To: ${to}`,
          `Subject: ${subject}`,
          '-------------------------------------------------------------------',
          text,
          '===================================================================',
          '',
        ].join('\n')
      );

      logMailOutcome('info', 'email_delivery_sent', {
        provider: 'console',
        category,
        requestId,
        to,
        status: 'sent',
      });

      return { delivered: true, provider: 'console', mode: 'console' };
    }

    if (provider === 'disabled') {
      logMailOutcome('error', 'email_delivery_failed', {
        provider: 'disabled',
        category,
        requestId,
        to,
        status: 'failed',
        errorCategory: 'MAIL_NOT_CONFIGURED',
      });
      throw new ApiError(
        500,
        'Transactional email delivery is not configured.',
        'MAIL_CONFIG_ERROR'
      );
    }

    if (provider === 'resend') {
      return sendViaResend({
        to,
        subject,
        text,
        html,
        category,
        requestId,
        config,
        fetchImpl: getFetch(),
      });
    }

    if (provider === 'smtp') {
      const fromAddress = String(config.EMAIL_FROM || config.MAIL_FROM || '').trim();
      if (!fromAddress || !config.SMTP_HOST || !config.SMTP_PORT || !config.SMTP_USER || !config.SMTP_PASS) {
        logMailOutcome('error', 'email_delivery_failed', {
          provider: 'smtp',
          category,
          requestId,
          to,
          status: 'failed',
          errorCategory: 'MAIL_CONFIG_ERROR',
        });
        throw new ApiError(500, 'SMTP email configuration is incomplete.', 'MAIL_CONFIG_ERROR');
      }

      try {
        const transporter = getSmtpTransporter(config);
        const info = await transporter.sendMail({
          from: fromAddress,
          to,
          subject,
          text,
          html,
        });

        logMailOutcome('info', 'email_delivery_sent', {
          provider: 'smtp',
          category,
          requestId,
          to,
          status: 'sent',
          messageId: info?.messageId || null,
        });

        return { delivered: true, provider: 'smtp', mode: 'smtp', messageId: info?.messageId || null };
      } catch (err) {
        logMailOutcome('error', 'email_delivery_failed', {
          provider: 'smtp',
          category,
          requestId,
          to,
          status: 'failed',
          errorCategory: err?.code || 'SMTP_ERROR',
        });
        throw new ApiError(
          502,
          'Unable to send email right now. Please try again later.',
          'EMAIL_DELIVERY_FAILED'
        );
      }
    }

    throw new ApiError(500, 'Unsupported email provider configuration.', 'MAIL_CONFIG_ERROR');
  }

  return {
    sendMail,

    async sendVerificationEmail({ to, fullName, otp, requestId = null }) {
      const config = getConfig();
      const template = buildEmailVerificationTemplate({
        fullName,
        otp,
        expiresMinutes: config.OTP_TTL_MINUTES,
      });
      return this.sendMail({
        to,
        ...template,
        category: 'email_verification',
        requestId,
      });
    },

    async sendPasswordResetEmail({ to, fullName, resetUrl, requestId = null }) {
      const config = getConfig();
      const template = buildPasswordResetTemplate({
        fullName,
        resetUrl,
        expiresMinutes: config.PASSWORD_RESET_TTL_MINUTES,
      });
      return this.sendMail({
        to,
        ...template,
        category: 'password_reset',
        requestId,
      });
    },

    async sendAccountNotificationEmail({
      to,
      fullName,
      title,
      message,
      reason = null,
      requestId = null,
    }) {
      const template = buildAccountNotificationTemplate({
        fullName,
        title,
        message,
        reason,
      });
      return this.sendMail({
        to,
        ...template,
        category: 'account_notification',
        requestId,
      });
    },
  };
}

export const mailService = createMailService();

export async function sendMail(options) {
  return mailService.sendMail(options);
}
