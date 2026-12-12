export function buildAccountNotificationTemplate({ fullName, title, message, reason = null }) {
  const subject = `CampusX: ${title}`;
  const textLines = [`Hi ${fullName},`, '', message];
  if (reason) {
    textLines.push('', `Reason: ${reason}`);
  }
  textLines.push('', 'Regards,', 'CampusX Verification Team');

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <h2 style="color: #4338ca; margin-bottom: 8px;">${title}</h2>
      <p>Hi ${fullName},</p>
      <p>${message}</p>
      ${
        reason
          ? `<div style="margin: 16px 0; padding: 12px 16px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b;"><strong>Reason:</strong> ${reason}</div>`
          : ''
      }
      <p style="font-size: 12px; color: #64748b; margin-top: 24px;">CampusX – Rent. Share. Earn. Connect.</p>
    </div>
  `;

  return { subject, text: textLines.join('\n'), html };
}
