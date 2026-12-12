export function buildEmailVerificationTemplate({ fullName, otp, expiresMinutes }) {
  const subject = 'Verify your CampusX college email address';
  const text = [
    `Hi ${fullName},`,
    '',
    'Welcome to CampusX – Rent. Share. Earn. Connect.',
    `Your 6-digit email verification OTP is: ${otp}`,
    '',
    `This code expires in ${expiresMinutes} minutes and can be used once.`,
    'If you did not create a CampusX account, please ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <h2 style="color: #4338ca; margin-bottom: 8px;">CampusX Email Verification</h2>
      <p>Hi ${fullName},</p>
      <p>Use the verification code below to verify your college email address:</p>
      <div style="margin: 20px 0; padding: 16px; border-radius: 12px; background: #eef2ff; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #3730a3;">
        ${otp}
      </div>
      <p style="font-size: 14px; color: #475569;">This OTP expires in <strong>${expiresMinutes} minutes</strong> and supports up to 5 verification attempts.</p>
      <p style="font-size: 12px; color: #64748b;">If you did not request this, you can safely ignore this message.</p>
    </div>
  `;

  return { subject, text, html };
}
