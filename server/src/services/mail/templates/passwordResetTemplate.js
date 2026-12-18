import { escapeHtml, sanitizeEmailHref } from './templateUtils.js';

export function buildPasswordResetTemplate({ fullName, resetUrl, expiresMinutes }) {
  const safeName = String(fullName || 'Student').trim() || 'Student';
  const safeMinutes = Number(expiresMinutes) || 15;
  const safeHref = sanitizeEmailHref(resetUrl);
  const escapedName = escapeHtml(safeName);
  const escapedHref = escapeHtml(safeHref);

  const subject = 'Reset your CampusX password';
  const text = [
    `Hi ${safeName},`,
    '',
    'We received a request to reset your CampusX account password.',
    `Open this single-use link to set a new password (valid for ${safeMinutes} minutes):`,
    safeHref,
    '',
    'If you did not request a password reset, please ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111111; background: #ffffff; border: 1px solid #e5e5e5; border-radius: 12px;">
      <p style="margin: 0 0 4px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #525252;">CampusX</p>
      <h2 style="color: #111111; margin: 0 0 12px; font-size: 20px;">Password Reset Request</h2>
      <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">Hi ${escapedName},</p>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">We received a request to reset your CampusX password. This single-use link expires in <strong>${safeMinutes} minutes</strong>.</p>
      <p style="margin: 24px 0;">
        <a href="${escapedHref}" style="display: inline-block; padding: 12px 20px; border-radius: 10px; background: #111111; color: #ffffff; text-decoration: none; font-weight: 600;">
          Reset Password
        </a>
      </p>
      <p style="margin: 0 0 12px; font-size: 12px; color: #525252; word-break: break-all;">Or copy this link: ${escapedHref}</p>
      <p style="margin: 0; font-size: 12px; color: #737373;">If you did not request a password reset, please ignore this email. Resetting your password signs out existing sessions.</p>
    </div>
  `;

  return { subject, text, html };
}
