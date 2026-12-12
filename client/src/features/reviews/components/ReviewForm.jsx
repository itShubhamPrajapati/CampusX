import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from '../../../components/ui/Button.jsx';
import { useCreateReviewMutation } from '../reviewHooks.js';
import { StarRating } from './StarRating.jsx';

export function ReviewForm({
  targetType,
  bookingId = null,
  serviceOrderId = null,
  revieweeName = 'your peer',
  onSubmitted = null,
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const createMutation = useCreateReviewMutation();

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      const payload = {
        targetType,
        rating,
        comment: comment.trim(),
        ...(targetType === 'RENTAL_BOOKING' ? { bookingId } : { serviceOrderId }),
      };
      const res = await createMutation.mutateAsync(payload);
      toast.success('Thank you! Your review has been published.');
      setComment('');
      if (onSubmitted) onSubmitted(res?.data?.review);
    } catch (error) {
      toast.error(error?.message || 'Unable to submit review.');
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="cx-glass space-y-4 rounded-2xl p-5 shadow-card"
    >
      <div>
        <h3 className="text-sm font-bold text-on-surface">
          Rate your experience with {revieweeName}
        </h3>
        <p className="mt-0.5 text-xs text-secondary-text">
          Reviews are permanent reputation signals tied to verified completed CampusX transactions.
        </p>
      </div>

      <div>
        <span className="block text-xs font-semibold text-on-surface">Your Rating</span>
        <div className="mt-1 flex items-center gap-3">
          <StarRating
            value={rating}
            onChange={setRating}
            readOnly={false}
            size="lg"
            label="Select rating"
          />
          <span className="text-sm font-bold tabular-nums text-on-surface">{rating} / 5</span>
        </div>
      </div>

      <div>
        <label htmlFor="review-comment-input" className="block text-xs font-semibold text-on-surface">
          Written feedback (optional, max 500 chars)
        </label>
        <textarea
          id="review-comment-input"
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={500}
          placeholder="Share punctuality, item care, communication, or delivery quality..."
          className="mt-1.5 w-full rounded-xl border border-outline bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>

      <div className="flex justify-end">
        <Button type="submit" size="sm" isLoading={createMutation.isPending}>
          Submit Review
        </Button>
      </div>
    </form>
  );
}
