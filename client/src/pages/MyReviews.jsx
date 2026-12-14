import { useState } from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { ReputationSummary } from '../features/reviews/components/ReputationSummary.jsx';
import { ReviewForm } from '../features/reviews/components/ReviewForm.jsx';
import { ReviewList } from '../features/reviews/components/ReviewList.jsx';
import {
  useMyReviewsQuery,
  useReviewEligibilityQuery,
  useUserReviewsQuery,
} from '../features/reviews/reviewHooks.js';
import { useAuth } from '../hooks/useAuth.js';

export function MyReviews() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('pending'); // pending | received | given
  const [selectedPending, setSelectedPending] = useState(null);

  const eligibilityQuery = useReviewEligibilityQuery();
  const receivedQuery = useUserReviewsQuery(user?.id);
  const authoredQuery = useMyReviewsQuery();

  const pendingItems = eligibilityQuery.data?.data?.pendingItems ?? [];
  const editWindowMinutes = eligibilityQuery.data?.data?.editWindowMinutes ?? 15;
  const receivedReviews = receivedQuery.data?.data?.reviews ?? [];
  const reputation = receivedQuery.data?.data?.reputation ?? null;
  const authoredReviews = authoredQuery.data?.data?.reviews ?? [];

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold text-on-surface">
            Reviews &amp; Reputation
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Manage ratings from completed rentals and digital service orders.
          </p>
        </div>
        {user?.id && (
          <Button as={Link} to={`/profile/${user.id}`} variant="outline" size="sm" className="shrink-0">
            <Award className="h-4 w-4" aria-hidden="true" />
            View Public Profile
          </Button>
        )}
      </div>

      {reputation && <ReputationSummary reputation={reputation} />}

      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
        <Button
          size="sm"
          variant={activeTab === 'pending' ? 'primary' : 'outline'}
          onClick={() => setActiveTab('pending')}
        >
          Pending Reviews ({pendingItems.length})
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'received' ? 'primary' : 'outline'}
          onClick={() => setActiveTab('received')}
        >
          Received ({receivedReviews.length})
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'given' ? 'primary' : 'outline'}
          onClick={() => setActiveTab('given')}
        >
          Written by Me ({authoredReviews.length})
        </Button>
      </div>

      {activeTab === 'pending' && (
        <div className="space-y-4">
          {eligibilityQuery.isLoading ? (
            <Spinner label="Checking completed transactions..." />
          ) : pendingItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-10 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-neutral-500" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-neutral-800">
                No completed transactions awaiting your review
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                Once a rental booking or service order reaches COMPLETED, you can rate your peer
                here or directly on its detail page.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingItems.map((item) => {
                const isSelected = selectedPending?.targetId === item.targetId;
                return (
                  <div
                    key={`${item.targetType}-${item.targetId}`}
                    className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={item.targetType === 'RENTAL_BOOKING' ? 'info' : 'neutral'}
                          >
                            {item.targetType === 'RENTAL_BOOKING' ? 'Rental' : 'Service Order'}
                          </Badge>
                          <span className="text-xs font-medium text-neutral-500">
                            {item.subtitle}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-bold text-neutral-900">{item.title}</p>
                        <p className="text-xs text-neutral-600">
                          Peer: {item.reviewee?.fullName || 'Campus Peer'} ({item.roleLabel})
                        </p>
                      </div>

                      <Button
                        size="sm"
                        variant={isSelected ? 'outline' : 'primary'}
                        onClick={() => setSelectedPending(isSelected ? null : item)}
                      >
                        {isSelected ? 'Close Form' : 'Leave Review'}
                      </Button>
                    </div>

                    {isSelected && (
                      <div className="mt-4">
                        <ReviewForm
                          targetType={item.targetType}
                          bookingId={item.bookingId}
                          serviceOrderId={item.serviceOrderId}
                          revieweeName={item.reviewee?.fullName || 'your peer'}
                          onSubmitted={() => {
                            setSelectedPending(null);
                            eligibilityQuery.refetch();
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'received' &&
        (receivedQuery.isLoading ? (
          <Spinner label="Loading received reviews..." />
        ) : (
          <ReviewList
            reviews={receivedReviews}
            emptyText="You haven't received any verified reviews yet."
          />
        ))}

      {activeTab === 'given' &&
        (authoredQuery.isLoading ? (
          <Spinner label="Loading authored reviews..." />
        ) : (
          <ReviewList
            reviews={authoredReviews}
            allowEdit
            editWindowMinutes={editWindowMinutes}
            emptyText="You haven't submitted any reviews yet."
          />
        ))}
    </div>
  );
}
