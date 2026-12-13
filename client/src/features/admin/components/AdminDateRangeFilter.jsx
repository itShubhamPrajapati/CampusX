import { Calendar } from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth.js';
import { useAdminCollegesQuery } from '../adminHooks.js';

const PRESET_OPTIONS = [
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: 'academic_year', label: 'Academic Year' },
  { key: 'custom', label: 'Custom Range' },
];

export function AdminDateRangeFilter({
  preset,
  onPresetChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  collegeId,
  onCollegeIdChange,
}) {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const collegesQuery = useAdminCollegesQuery({ enabled: isSuperAdmin });
  const colleges = collegesQuery.data?.data?.colleges ?? [];

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-outline bg-surface p-4 shadow-card lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-secondary-text">
          <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Window:
        </span>
        {PRESET_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => onPresetChange(opt.key)}
            className={[
              'min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              preset === opt.key
                ? 'bg-primary text-on-primary shadow-card'
                : 'border border-outline bg-background text-secondary-text hover:bg-surface-variant hover:text-on-surface',
            ].join(' ')}
          >
            {opt.label}
          </button>
        ))}

        {preset === 'custom' && (
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 pt-1 sm:w-auto sm:pl-2 sm:pt-0">
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => onFromDateChange(e.target.value)}
              className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-outline bg-surface px-2.5 py-1 text-xs text-on-surface sm:flex-initial"
            />
            <span className="text-xs text-secondary-text">to</span>
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => onToDateChange(e.target.value)}
              className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-outline bg-surface px-2.5 py-1 text-xs text-on-surface sm:flex-initial"
            />
          </div>
        )}
      </div>

      {isSuperAdmin && typeof onCollegeIdChange === 'function' && (
        <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
          <label
            htmlFor="admin-scope-college"
            className="shrink-0 text-xs font-semibold text-secondary-text"
          >
            Campus Scope:
          </label>
          <select
            id="admin-scope-college"
            value={collegeId || ''}
            onChange={(e) => onCollegeIdChange(e.target.value)}
            className="min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-medium text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-auto"
          >
            <option value="">All Campuses (Platform-Wide)</option>
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
