import { useAuth } from '../../../hooks/useAuth.js';
import { useAdminCollegesQuery } from '../adminHooks.js';

export function AdminCollegeSelect({
  value = '',
  onChange,
  includeAllOption = true,
  allLabel = 'All Colleges',
  ariaLabel = 'Filter by college',
  className = '',
}) {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const collegesQuery = useAdminCollegesQuery({
    enabled: isSuperAdmin,
  });

  if (!isSuperAdmin) return null;

  const colleges = collegesQuery.data?.data?.colleges ?? [];

  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={[
        'min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-auto',
        className,
      ].join(' ')}
    >
      {includeAllOption && <option value="">{allLabel}</option>}
      {colleges.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
