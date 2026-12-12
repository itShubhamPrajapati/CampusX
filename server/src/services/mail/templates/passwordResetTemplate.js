export function buildPasswordResetTemplate({ fullName, resetUrl, expiresMinutes }) {
  const subject = 'Reset your CampusX password';
  const text = [
    `Hi ${fullName},`,
    '',
    'We received a request to reset your CampusX account password.',
    `Open this single-use link to set a new password (valid for ${expiresMinutes} minutes):`,
    resetUrl,
    '',
    'If you did not request a password reset, please ignore this message.',
  ].join('\n');

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <h2 style="color: #4338ca; margin-bottom: 8px;">CampusX Password Reset</h2>
      <p>Hi ${fullName},</p>
      <p>We received a request to reset your password. This single-use link is valid for <strong>${expiresMinutes} minutes</strong>.</p>
      <p style="margin: 24px 0;">
        <a href="${resetUrl}" style="display: inline-block; padding: 12px 20px; border-radius: 10px; background: #4338ca; color: #ffffff; text-decoration: none; font-weight: 600;">
          Reset Password
        </a>
      </p>
      <p style="font-size: 13px; color: #475569; word-break: break-all;">Or copy this link: ${resetUrl}</p>
      <p style="font-size: 12px; color: #64748b;">After resetting your password, all existing login sessions will be signed out.</p>
    </div>
  `;

  return { subject, text, html };
}
