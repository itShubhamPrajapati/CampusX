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
        'min-h-[38px] rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700',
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
