export function getPostAuthRoute(user) {
  if (!user) return '/login';
  if (user.accountStatus === 'SUSPENDED') return '/verification-pending';
  if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') return '/admin';
  if (!user.isEmailVerified) return '/verify-email';
  if (user.verificationStatus !== 'VERIFIED') return '/verification-pending';
  return '/dashboard';
}

export function getVerificationBadgeMeta(user) {
  if (!user) {
    return { variant: 'neutral', label: 'Guest' };
  }
  if (user.accountStatus === 'SUSPENDED') {
    return { variant: 'error', label: 'Suspended' };
  }
  if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') {
    return { variant: 'indigo', label: user.role };
  }
  if (!user.isEmailVerified) {
    return { variant: 'warning', label: 'Email Unverified' };
  }
  switch (user.verificationStatus) {
    case 'VERIFIED':
      return { variant: 'success', label: 'Verified Student' };
    case 'PENDING_VERIFICATION':
      return { variant: 'warning', label: 'Pending Approval' };
    case 'REJECTED':
      return { variant: 'error', label: 'Verification Rejected' };
    default:
      return { variant: 'neutral', label: 'ID Not Submitted' };
  }
}

export function formatAcademicYear(year) {
  const map = {
    FIRST_YEAR: 'First Year',
    SECOND_YEAR: 'Second Year',
    THIRD_YEAR: 'Third Year',
    FOURTH_YEAR: 'Fourth Year',
    POSTGRADUATE: 'Postgraduate',
  };
  return map[year] || 'Not specified';
}
