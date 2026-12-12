import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { buildAccountNotificationTemplate } from './templates/accountNotificationTemplate.js';
import { buildEmailVerificationTemplate } from './templates/emailVerificationTemplate.js';
import { buildPasswordResetTemplate } from './templates/passwordResetTemplate.js';

let smtpTransporter = null;

function getSmtpTransporter() {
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

export async function sendMail({ to, subject, text, html }) {
  if (env.MAIL_MODE === 'console') {
    if (env.APP_ENV === 'production') {
      throw new ApiError(
        500,
        'Console mail mode is not permitted in production.',
        'MAIL_CONFIG_ERROR'
      );
    }

    if (env.NODE_ENV !== 'test') {
      console.info(
        [
          '',
          '================ [DEVELOPMENT ONLY - CAMPUSX MAIL] ================',
          `To: ${to}`,
          `Subject: ${subject}`,
          '-------------------------------------------------------------------',
          text,
          '===================================================================',
          '',
        ].join('\n')
      );
    }

    return { delivered: true, mode: 'console' };
  }

  const transporter = getSmtpTransporter();
  const info = await transporter.sendMail({
    from: env.MAIL_FROM,
    to,
    subject,
    text,
    html,
  });

  return { delivered: true, mode: 'smtp', messageId: info.messageId };
}

export const mailService = {
  sendMail,

  async sendVerificationEmail({ to, fullName, otp }) {
    const template = buildEmailVerificationTemplate({
      fullName,
      otp,
      expiresMinutes: env.OTP_TTL_MINUTES,
    });
    return this.sendMail({ to, ...template });
  },

  async sendPasswordResetEmail({ to, fullName, resetUrl }) {
    const template = buildPasswordResetTemplate({
      fullName,
      resetUrl,
      expiresMinutes: env.PASSWORD_RESET_TTL_MINUTES,
    });
    return this.sendMail({ to, ...template });
  },

  async sendAccountNotificationEmail({ to, fullName, title, message, reason = null }) {
    const template = buildAccountNotificationTemplate({
      fullName,
      title,
      message,
      reason,
    });
    return this.sendMail({ to, ...template });
  },
};
