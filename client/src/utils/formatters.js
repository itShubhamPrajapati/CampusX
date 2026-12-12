/**
 * Formats an integer paise amount into Indian Rupees (INR).
 * Kept ready for future rental/service pricing modules.
 */
export function formatPaiseToINR(paise, { compactWholeRupees = false } = {}) {
  const safePaise = Number.isInteger(paise) ? paise : 0;
  const hasFraction = safePaise % 100 !== 0;

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: compactWholeRupees && !hasFraction ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safePaise / 100);
}

/**
 * Resolves relative server upload paths (/uploads/...) against API origin.
 */
export function resolveMediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
  const serverOrigin = apiBase.replace(/\/api\/v1\/?$/, '');
  return `${serverOrigin}${url.startsWith('/') ? url : `/${url}`}`;
}

/**
 * Formats a UTC ISO timestamp in Asia/Kolkata timezone.
 */
export function formatISTTimestamp(isoString) {
  if (!isoString) return 'N/A';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'N/A';

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

