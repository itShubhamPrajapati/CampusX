import { escapeHtml } from './templateUtils.js';

export function buildEmailVerificationTemplate({ fullName, otp, expiresMinutes }) {
  const safeName = String(fullName || 'Student').trim() || 'Student';
  const safeOtp = String(otp || '').trim();
  const safeMinutes = Number(expiresMinutes) || 5;
  const escapedName = escapeHtml(safeName);
  const escapedOtp = escapeHtml(safeOtp);

  const subject = 'Verify your CampusX college email address';
  const text = [
    `Hi ${safeName},`,
    '',
    'Welcome to CampusX – Rent. Share. Earn. Connect.',
    `Your 6-digit email verification OTP is: ${safeOtp}`,
    '',
    `This code expires in ${safeMinutes} minutes and can be used once.`,
    'If you did not create a CampusX account, please ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111111; background: #ffffff; border: 1px solid #e5e5e5; border-radius: 12px;">
      <p style="margin: 0 0 4px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #525252;">CampusX</p>
      <h2 style="color: #111111; margin: 0 0 12px; font-size: 20px;">Verify Your College Email</h2>
      <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">Hi ${escapedName},</p>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">Welcome to CampusX – Rent. Share. Earn. Connect. Enter this 6-digit verification code to verify your college email address:</p>
      <div style="margin: 20px 0; padding: 16px; border-radius: 10px; background: #f5f5f5; border: 1px solid #d4d4d4; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #111111;">
        ${escapedOtp}
      </div>
      <p style="margin: 0 0 8px; font-size: 13px; color: #404040;">This verification code expires in <strong>${safeMinutes} minutes</strong> and can be used <strong>once</strong> (up to 5 verification attempts).</p>
      <p style="margin: 0; font-size: 12px; color: #737373;">If you did not initiate CampusX registration, you can safely ignore this email.</p>
    </div>
  `;

  return { subject, text, html };
}
