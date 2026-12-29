const PLACEHOLDER_EMAIL_PATTERN = /^(privacy@campusx\.local|.+@example\.(com|org|net)|.+\.local)$/i;

/**
 * Returns a configured monitored privacy contact email or null if absent/placeholder.
 * Never exposes internal ".local" placeholder addresses in user-facing UI.
 */
export function getConfiguredPrivacyContactEmail(email) {
  const cleaned = String(email || '').trim();
  if (!cleaned || PLACEHOLDER_EMAIL_PATTERN.test(cleaned)) {
    return null;
  }
  return cleaned;
}

const AGE_STATUS_LABELS = {
  UNDECLARED: 'Not declared yet',
  DECLARED_ADULT: 'Declared 18 or older',
  DECLARED_MINOR: 'Under 18 (Protected)',
  PENDING_PARENTAL_CONSENT: 'Pending parental consent',
  VERIFIED_PARENT_CONSENT: 'Parental consent verified',
};

export function formatAgeVerificationLabel(status) {
  return AGE_STATUS_LABELS[status] || 'Not declared yet';
}

export function getPrivacyStatusGuidance(status) {
  const normalized = String(status || '').toUpperCase();
  if (normalized === 'OPEN' || normalized === 'SUBMITTED' || normalized === 'PENDING') {
    return 'Received — our privacy officer will review and respond within the published SLA.';
  }
  if (normalized === 'IN_REVIEW' || normalized === 'IN_PROGRESS' || normalized === 'UNDER_REVIEW') {
    return 'Under review — additional verification may be requested before completion.';
  }
  if (normalized === 'RESOLVED' || normalized === 'COMPLETED' || normalized === 'CLOSED') {
    return 'Completed — see the officer response below for the recorded outcome.';
  }
  if (normalized === 'REJECTED' || normalized === 'DENIED') {
    return 'Closed with explanation — review the officer note or file a follow-up grievance.';
  }
  return 'Tracked with full timestamped history in Asia/Kolkata (IST).';
}
