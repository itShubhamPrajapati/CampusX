import { useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  Flag,
  GraduationCap,
  Package,
  ShieldCheck,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { ReportModal } from '../features/reports/components/ReportModal.jsx';
import { ReputationSummary } from '../features/reviews/components/ReputationSummary.jsx';
import { ReviewList } from '../features/reviews/components/ReviewList.jsx';
import { usePublicProfileQuery } from '../features/reviews/reviewHooks.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp } from '../utils/formatters.js';

export function PublicStudentProfile() {
  const { userId } = useParams();
  const { user } = useAuth();
  const [reportOpen, setReportOpen] = useState(false);

  const profileQuery = usePublicProfileQuery(userId);

  if (profileQuery.isLoading) {
    return <Spinner fullHeight label="Loading student reputation profile..." />;
  }

  if (profileQuery.isError) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <ErrorState
          title="Could Not Load Student Profile"
          message={profileQuery.error?.message}
          onRetry={() => profileQuery.refetch()}
        />
      </div>
    );
  }

  const { profile, reputation, recentReviews = [] } = profileQuery.data?.data || {};
  const isSelf = user && profile && String(user.id) === String(profile.id);

  return (
    <div className="cx-enter mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      {/* Profile Header */}
      <div className="rounded-xl border border-outline bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-primary font-display text-xl font-extrabold text-on-primary">
              {(profile?.fullName || 'CX').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold text-on-surface">
                  {profile?.fullName}
                </h1>
                {profile?.verificationStatus === 'VERIFIED' && (
                  <Badge variant="success">
                    <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                    Verified Student
                  </Badge>
                )}
              </div>

              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-secondary-text">
                {profile?.college?.name && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
                    {profile.college.name}
                  </span>
                )}
                {profile?.department && (
                  <span className="inline-flex items-center gap-1">
                    <GraduationCap className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
                    {profile.department}
                  </span>
                )}
                {profile?.memberSince && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
                    Joined {formatISTTimestamp(profile.memberSince)}
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium tabular-nums text-on-surface">
                <span className="inline-flex items-center gap-1 rounded-lg border border-outline bg-background px-2.5 py-1">
                  <Package className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {profile?.activeRentalListingsCount ?? 0} active rental listings
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-outline bg-background px-2.5 py-1">
                  <Briefcase className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {profile?.activeServiceListingsCount ?? 0} active service listings
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSelf ? (
              <Button as={Link} to="/profile" variant="outline" size="sm">
                Edit My Profile
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setReportOpen(true)}>
                <Flag className="h-3.5 w-3.5 text-error" aria-hidden="true" />
                Report User
              </Button>
            )}
          </div>
        </div>

        {profile?.providerProfile && (
          <div className="mt-5 border-t border-outline pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
              Student Service Profile
            </p>
            <p className="mt-1 text-sm font-semibold text-on-surface">
              {profile.providerProfile.headline}
            </p>
            {profile.providerProfile.bio && (
              <p className="mt-1 text-sm text-secondary-text">{profile.providerProfile.bio}</p>
            )}
            {Array.isArray(profile.providerProfile.skills) &&
              profile.providerProfile.skills.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {profile.providerProfile.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full bg-primary-container px-2.5 py-0.5 text-xs font-medium text-on-primary-container"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
          </div>
        )}
      </div>

      {/* Reputation */}
      <ReputationSummary reputation={reputation} />

      {/* Reviews */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold tabular-nums text-on-surface">
          Verified Reviews ({reputation?.totalReviews ?? recentReviews.length})
        </h2>
        <ReviewList
          reviews={recentReviews}
          emptyText="This student has no public transaction reviews yet."
        />
      </div>

      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="USER"
        targetId={profile?.id || ''}
        targetLabel={profile?.fullName || 'Student'}
      />
    </div>
  );
}
