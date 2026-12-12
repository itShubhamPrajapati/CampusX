import { Award, CheckCircle2, User } from 'lucide-react';
import { formatAcademicYear } from '../../auth/authUtils.js';
import { resolveMediaUrl } from '../../../utils/formatters.js';

export function ProviderProfileCard({ provider, providerProfile }) {
  if (!provider) return null;

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-card">
      <div className="flex items-start gap-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-brand-100 text-brand-700">
          {provider.profileImage ? (
            <img
              src={resolveMediaUrl(provider.profileImage)}
              alt={provider.fullName}
              className="h-full w-full object-cover grayscale"
            />
          ) : (
            <User className="h-6 w-6" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-bold text-neutral-900">
              {provider.fullName}
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-neutral-50 px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Verified Peer
            </span>
          </div>
          <p className="mt-0.5 text-xs text-neutral-500">
            {provider.department ? `${provider.department} • ` : ''}
            {formatAcademicYear(provider.academicYear)}
          </p>
          {providerProfile?.headline && (
            <p className="mt-1.5 text-xs font-medium text-neutral-700">{providerProfile.headline}</p>
          )}
        </div>
      </div>

      {providerProfile?.skills?.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {providerProfile.skills.slice(0, 6).map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 px-2.5 py-1 text-[11px] font-medium text-neutral-700"
            >
              <Award className="h-3 w-3 text-brand-700" aria-hidden="true" />
              {skill}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
