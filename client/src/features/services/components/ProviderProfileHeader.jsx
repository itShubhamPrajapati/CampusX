import { CheckCircle2, User } from 'lucide-react';
import { formatAcademicYear } from '../../auth/authUtils.js';
import { resolveMediaUrl } from '../../../utils/formatters.js';

export function ProviderProfileHeader({ profile }) {
  if (!profile) return null;
  const person = profile.provider;

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-brand-100 text-brand-700">
          {person?.profileImage ? (
            <img
              src={resolveMediaUrl(person.profileImage)}
              alt={person.fullName}
              className="h-full w-full object-cover grayscale"
            />
          ) : (
            <User className="h-7 w-7" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-bold text-neutral-900">
              {person?.fullName || 'Verified Student'}
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-xs font-semibold text-neutral-700">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {profile.isAvailable ? 'Available for Orders' : 'Currently Busy'}
            </span>
          </div>
          <p className="text-sm font-medium text-brand-700">{profile.headline}</p>
          <p className="text-xs text-neutral-500">
            {person?.department ? `${person.department} • ` : ''}
            {formatAcademicYear(person?.academicYear)}
          </p>
        </div>
      </div>

      {profile.bio && (
        <p className="mt-4 whitespace-pre-line border-t border-neutral-100 pt-4 text-sm leading-relaxed text-neutral-700">
          {profile.bio}
        </p>
      )}

      {profile.skills?.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {profile.skills.map((skill) => (
            <span
              key={skill}
              className="rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700"
            >
              {skill}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
