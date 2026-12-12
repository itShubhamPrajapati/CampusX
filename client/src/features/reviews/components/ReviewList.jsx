import { useState } from 'react';
import { Edit3, EyeOff, Flag } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatISTTimestamp } from '../../../utils/formatters.js';
import { ReportModal } from '../../reports/components/ReportModal.jsx';
import { useUpdateReviewMutation } from '../reviewHooks.js';
import { StarRating } from './StarRating.jsx';

export function ReviewList({
  reviews = [],
  emptyText = 'No reviews yet.',
  allowEdit = false,
  editWindowMinutes = 15,
}) {
  const { user } = useAuth();
  const [editingId, setEditingId] = useState(null);
  const [editComment, setEditComment] = useState('');
  const [reportTarget, setReportTarget] = useState(null);
  const updateMutation = useUpdateReviewMutation();

  function canEditWithinWindow(review) {
    if (!allowEdit || !user || String(review.reviewerId) !== String(user.id)) return false;
    if (review.isHidden || editWindowMinutes <= 0) return false;
    return Date.now() - new Date(review.createdAt).getTime() <= editWindowMinutes * 60 * 1000;
  }

  async function saveEdit(reviewId) {
    const trimmed = editComment.trim();
    if (!trimmed) {
      toast.error('Review comment cannot be empty.');
      return;
    }
    try {
      await updateMutation.mutateAsync({ id: reviewId, payload: { comment: trimmed } });
      toast.success('Review comment updated.');
      setEditingId(null);
      setEditComment('');
    } catch (error) {
      toast.error(error?.message || 'Unable to update review.');
    }
  }

  if (reviews.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center text-sm text-neutral-500">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {reviews.map((rev) => {
        const isAuthor = user && String(rev.reviewerId) === String(user.id);
        const reviewerName = rev.reviewer?.fullName || 'Verified Peer';
        const isEditing = editingId === rev.id;

        return (
          <div
            key={rev.id}
            className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  {rev.reviewer?.id ? (
                    <Link
                      to={`/profile/${rev.reviewer.id}`}
                      className="text-sm font-bold text-neutral-900 hover:text-brand-700 hover:underline"
                    >
                      {reviewerName}
                    </Link>
                  ) : (
                    <span className="text-sm font-bold text-neutral-900">{reviewerName}</span>
                  )}
                  <Badge variant={rev.targetType === 'RENTAL_BOOKING' ? 'info' : 'neutral'}>
                    {rev.targetType === 'RENTAL_BOOKING' ? 'Rental' : 'Service Order'}
                  </Badge>
                  {rev.isHidden && (
                    <Badge variant="danger">
                      <EyeOff className="mr-1 h-3 w-3" aria-hidden="true" />
                      Hidden by Moderator
                    </Badge>
                  )}
                </div>
                {rev.reviewer?.department && (
                  <p className="text-[11px] text-neutral-500">{rev.reviewer.department}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <StarRating value={rev.rating} size="sm" />
                {canEditWithinWindow(rev) && !isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(rev.id);
                      setEditComment(rev.comment || '');
                    }}
                    className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                    title="Edit comment"
                    aria-label="Edit review comment"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                )}
                {!isAuthor && (
                  <button
                    type="button"
                    onClick={() =>
                      setReportTarget({
                        targetType: 'REVIEW',
                        targetId: rev.id,
                        targetLabel: `Review by ${reviewerName}`,
                      })
                    }
                    className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-50 hover:text-neutral-600"
                    title="Report review"
                    aria-label="Report review"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {isEditing ? (
              <div className="mt-3 space-y-2">
                <textarea
                  rows={2}
                  value={editComment}
                  onChange={(e) => setEditComment(e.target.value)}
                  maxLength={500}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setEditingId(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    isLoading={updateMutation.isPending}
                    onClick={() => saveEdit(rev.id)}
                  >
                    Save Comment
                  </Button>
                </div>
              </div>
            ) : (
              rev.comment && (
                <p className="mt-2.5 whitespace-pre-wrap text-sm text-neutral-700">{rev.comment}</p>
              )
            )}

            <p className="mt-2 text-[11px] text-neutral-400">
              {formatISTTimestamp(rev.createdAt)}
              {rev.editedAt ? ' (edited)' : ''}
            </p>
          </div>
        );
      })}

      <ReportModal
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType="REVIEW"
        targetId={reportTarget?.targetId || ''}
        targetLabel={reportTarget?.targetLabel || ''}
      />
    </div>
  );
}
