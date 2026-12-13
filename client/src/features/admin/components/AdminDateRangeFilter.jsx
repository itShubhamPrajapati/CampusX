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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-600">
          <Calendar className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
          Window:
        </span>
        {PRESET_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => onPresetChange(opt.key)}
            className={[
              'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              preset === opt.key
                ? 'bg-brand-700 text-white'
                : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200',
            ].join(' ')}
          >
            {opt.label}
          </button>
        ))}

        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 pl-2">
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => onFromDateChange(e.target.value)}
              className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs text-neutral-900"
            />
            <span className="text-xs text-neutral-400">to</span>
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => onToDateChange(e.target.value)}
              className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs text-neutral-900"
            />
          </div>
        )}
      </div>

      {isSuperAdmin && typeof onCollegeIdChange === 'function' && (
        <div className="flex items-center gap-2">
          <label htmlFor="admin-scope-college" className="text-xs font-semibold text-neutral-600">
            Campus Scope:
          </label>
          <select
            id="admin-scope-college"
            value={collegeId || ''}
            onChange={(e) => onCollegeIdChange(e.target.value)}
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-900"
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
