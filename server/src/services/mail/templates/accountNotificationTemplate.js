import { escapeHtml } from './templateUtils.js';

export function buildAccountNotificationTemplate({ fullName, title, message, reason = null }) {
  const safeName = String(fullName || 'Student').trim() || 'Student';
  const safeTitle = String(title || 'Account Update').trim();
  const safeMessage = String(message || '').trim();
  const safeReason = reason ? String(reason).trim() : null;

  const subject = `CampusX: ${safeTitle}`;
  const textLines = [`Hi ${safeName},`, '', safeMessage];
  if (safeReason) {
    textLines.push('', `Reason: ${safeReason}`);
  }
  textLines.push('', 'Regards,', 'CampusX Verification Team');

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111111; background: #ffffff; border: 1px solid #e5e5e5; border-radius: 12px;">
      <p style="margin: 0 0 4px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #525252;">CampusX</p>
      <h2 style="color: #111111; margin: 0 0 12px; font-size: 20px;">${escapeHtml(safeTitle)}</h2>
      <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">Hi ${escapeHtml(safeName)},</p>
      <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">${escapeHtml(safeMessage)}</p>
      ${
        safeReason
          ? `<div style="margin: 16px 0; padding: 12px 16px; border-radius: 10px; background: #f5f5f5; border: 1px solid #d4d4d4; color: #111111;"><strong>Reason:</strong> ${escapeHtml(safeReason)}</div>`
          : ''
      }
      <p style="font-size: 12px; color: #737373; margin-top: 24px;">CampusX – Rent. Share. Earn. Connect.</p>
    </div>
  `;

  return { subject, text: textLines.join('\n'), html };
}
