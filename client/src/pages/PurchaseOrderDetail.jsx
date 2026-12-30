import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  CreditCard,
  MapPin,
  MessageSquare,
  PackageCheck,
  Star,
  User,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { DownloadButton } from '../components/ui/DownloadButton.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ProgressTimeline } from '../components/ui/ProgressTimeline.jsx';
import { buildPurchaseTimeline } from '../components/ui/progressTimelineBuilders.js';
import { CopyTextButton } from '../components/ui/QuickActionButtons.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import PeekRating from '../components/ui/PeekRating.jsx';
import { chatApi } from '../features/chat/chatApi.js';
import { documentApi } from '../features/documents/documentApi.js';
import { reviewApi } from '../features/reviews/reviewApi.js';
import { PurchaseOrderStatusBadge } from '../features/marketplace/components/PurchaseOrderStatusBadge.jsx';
import {
  useCancelPurchaseOrder,
  usePurchaseOrderDetail,
  useTransitionPurchaseOrder,
} from '../features/marketplace/marketplaceHooks.js';
import { formatConditionLabel } from '../features/marketplace/marketplaceSchemas.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp, formatPaiseToINR, resolveMediaUrl } from '../utils/formatters.js';

export function PurchaseOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const orderQuery = usePurchaseOrderDetail(id);
  const transitionMutation = useTransitionPurchaseOrder();
  const cancelMutation = useCancelPurchaseOrder();

  const [cancelReason, setCancelReason] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);

  const [eligibility, setEligibility] = useState(null);
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const order = orderQuery.data?.data?.order;

  useEffect(() => {
    let mounted = true;
    if (order?.orderStatus === 'COMPLETED') {
      reviewApi
        .getEligibility({ targetType: 'PURCHASE_ORDER', purchaseOrderId: order.id })
        .then((res) => {
          if (mounted) setEligibility(res?.data || null);
        })
        .catch(() => {});
    }
    return () => {
      mounted = false;
    };
  }, [order?.id, order?.orderStatus]);

  if (orderQuery.isLoading) {
    return <Spinner fullHeight label="Loading purchase order..." />;
  }

  if (orderQuery.isError || !order) {
    return (
      <div className="mx-auto max-w-2xl">
        <ErrorState
          title="Could Not Load Order"
          message={orderQuery.error?.message || 'Purchase order could not be loaded.'}
          onRetry={() => orderQuery.refetch()}
        />
      </div>
    );
  }

  const isBuyer = user && String(order.buyer?.id || order.buyerId) === String(user.id);
  const isStudentSeller =
    user &&
    order.sellerType === 'STUDENT' &&
    String(order.seller?.id || order.sellerId) === String(user.id);
  const isCollegeAdmin =
    user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && order.sellerType === 'COLLEGE';
  const canSellerAdvance = isStudentSeller || isCollegeAdmin;

  const canCancel = !['CANCELLED', 'REFUNDED', 'REFUND_PENDING', 'COMPLETED', 'DISPUTED'].includes(
    order.orderStatus
  );
  const firstItem = order.items?.[0];

  async function handleTransition(nextStatus) {
    try {
      await transitionMutation.mutateAsync({ id: order.id, status: nextStatus });
      toast.success(`Order updated to ${nextStatus}.`);
    } catch (err) {
      toast.error(err?.message || 'Unable to update order status.');
    }
  }

  async function handleCancelSubmit(e) {
    e.preventDefault();
    if (cancelReason.trim().length < 3) {
      toast.error('Enter a brief cancellation reason.');
      return;
    }
    try {
      await cancelMutation.mutateAsync({ id: order.id, reason: cancelReason.trim() });
      toast.success('Order cancelled cleanly and stock released.');
      setShowCancelForm(false);
    } catch (err) {
      toast.error(err?.message || 'Cancellation failed.');
    }
  }

  async function handleOpenChat() {
    setOpeningChat(true);
    try {
      const res = await chatApi.ensureConversation({
        contextType: 'PURCHASE_ORDER',
        purchaseOrderId: order.id,
      });
      const convId = res?.data?.conversation?.id;
      if (convId) {
        navigate(`/dashboard/messages/${convId}`);
      }
    } catch (err) {
      toast.error(err?.message || 'Unable to open order conversation.');
    } finally {
      setOpeningChat(false);
    }
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      await reviewApi.createReview({
        targetType: 'PURCHASE_ORDER',
        purchaseOrderId: order.id,
        rating,
        comment: reviewComment.trim(),
      });
      toast.success('Thank you! Your transaction review has been recorded.');
      const next = await reviewApi.getEligibility({
        targetType: 'PURCHASE_ORDER',
        purchaseOrderId: order.id,
      });
      setEligibility(next?.data || null);
    } catch (err) {
      toast.error(err?.message || 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="cx-enter mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to="/dashboard/marketplace" variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Marketplace
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <CopyTextButton value={order.orderNumber} label="Copy Order ID" toastMessage="Order ID copied." />
          <DownloadButton
            label="Download Order Summary"
            variant="outline"
            onDownload={() => documentApi.downloadPurchaseOrderPdf(order.id, order.orderNumber)}
          />
          <Badge variant="neutral">
            {order.sellerType === 'COLLEGE' ? 'Official College Store' : 'Peer Purchase'}
          </Badge>
          <PurchaseOrderStatusBadge status={order.orderStatus} />
        </div>
      </div>

      <ProgressTimeline title="Purchase Progress" {...buildPurchaseTimeline(order)} />

      {/* Header & Item Snapshot */}
      <div className="cx-surface p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-4">
            {firstItem?.thumbnailUrl && (
              <img
                src={resolveMediaUrl(firstItem.thumbnailUrl)}
                alt={firstItem.title}
                className="h-20 w-20 shrink-0 rounded-xl border border-outline bg-background object-contain p-1.5"
              />
            )}
            <div>
              <p className="font-mono text-xs font-bold text-primary">{order.orderNumber}</p>
              <h1 className="mt-1 font-headline text-2xl font-extrabold text-on-surface">
                {firstItem?.title || 'Purchase Order'}
              </h1>
              <p className="mt-1 text-xs text-secondary-text">
                Qty: <strong className="text-on-surface">{firstItem?.quantity || 1}</strong> •
                Condition:{' '}
                <strong className="text-on-surface">
                  {formatConditionLabel(firstItem?.productCondition)}
                </strong>
              </p>
              <p className="mt-1 text-xs text-secondary-text">
                Payment Status: <strong className="text-on-surface">{order.paymentStatus}</strong>
              </p>
            </div>
          </div>

          <div className="text-left tabular-nums sm:text-right">
            <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
              Total Payable (Test Mode)
            </p>
            <p className="text-2xl font-extrabold text-on-surface">
              {formatPaiseToINR(order.totalPaise, { compactWholeRupees: true })}
            </p>
            {order.refundedAmountPaise > 0 && (
              <p className="mt-1 text-xs text-secondary-text">
                Refunded: {formatPaiseToINR(order.refundedAmountPaise, { compactWholeRupees: true })}
              </p>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-wrap gap-3 border-t border-outline pt-4">
          {isBuyer && order.orderStatus === 'PENDING_PAYMENT' && (
            <Button as={Link} to={`/dashboard/purchase-orders/${order.id}/checkout`} variant="primary">
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              Complete Test Payment
            </Button>
          )}

          {canSellerAdvance && order.orderStatus === 'CONFIRMED' && (
            <>
              <Button
                type="button"
                variant="outline"
                isLoading={transitionMutation.isPending}
                onClick={() => handleTransition('PREPARING')}
              >
                Mark Preparing
              </Button>
              <Button
                type="button"
                variant="primary"
                isLoading={transitionMutation.isPending}
                onClick={() => handleTransition('READY_FOR_PICKUP')}
              >
                Mark Ready for Pickup
              </Button>
            </>
          )}

          {canSellerAdvance && order.orderStatus === 'PREPARING' && (
            <Button
              type="button"
              variant="primary"
              isLoading={transitionMutation.isPending}
              onClick={() => handleTransition('READY_FOR_PICKUP')}
            >
              Mark Ready for Pickup
            </Button>
          )}

          {(isBuyer || canSellerAdvance) && order.orderStatus === 'READY_FOR_PICKUP' && (
            <Button
              type="button"
              variant="primary"
              isLoading={transitionMutation.isPending}
              onClick={() => handleTransition('COMPLETED')}
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
              Confirm Pickup Completed
            </Button>
          )}

          {order.sellerType === 'STUDENT' ? (
            <Button type="button" variant="outline" isLoading={openingChat} onClick={handleOpenChat}>
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              Message {isBuyer ? 'Seller' : 'Buyer'}
            </Button>
          ) : (
            <span className="inline-flex items-center rounded-xl border border-outline bg-background px-3 py-2 text-xs font-medium text-secondary-text">
              Official Store Support: Visit {order.pickupDetails?.location || 'College Store Counter'}
            </span>
          )}

          {canCancel && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowCancelForm((v) => !v)}
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Cancel Order
            </Button>
          )}
        </div>

        {showCancelForm && canCancel && (
          <form
            onSubmit={handleCancelSubmit}
            className="mt-4 space-y-3 rounded-xl border border-outline bg-background p-4"
          >
            <label htmlFor="cancel-po-reason" className="block text-xs font-bold text-on-surface">
              Cancellation Reason *
            </label>
            <input
              id="cancel-po-reason"
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Explain why you are cancelling this purchase order..."
              className="min-h-[40px] w-full rounded-lg border border-outline bg-surface px-3 text-xs text-on-surface"
            />
            <div className="flex gap-2">
              <Button type="submit" variant="primary" size="sm" isLoading={cancelMutation.isPending}>
                Confirm Cancel {order.paymentStatus === 'PAID' ? '& Issue Test Refund' : ''}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowCancelForm(false)}
              >
                Keep Order
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Parties & Pickup */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="cx-surface p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
            Buyer &amp; Seller
          </p>
          <div className="mt-3 space-y-2.5 text-xs">
            <p className="flex items-center gap-2 text-on-surface">
              <User className="h-4 w-4 text-secondary-text" aria-hidden="true" />
              <span>
                Buyer: <strong>{order.buyer?.fullName || 'Verified Student'}</strong>
              </span>
            </p>
            <p className="flex items-center gap-2 text-on-surface">
              {order.sellerType === 'COLLEGE' ? (
                <Building2 className="h-4 w-4 text-on-surface" aria-hidden="true" />
              ) : (
                <User className="h-4 w-4 text-secondary-text" aria-hidden="true" />
              )}
              <span>
                Seller:{' '}
                <strong>
                  {order.sellerType === 'COLLEGE'
                    ? order.storeNameSnapshot || 'Official College Store'
                    : order.seller?.fullName || 'Verified Student'}
                </strong>
              </span>
            </p>
          </div>
        </div>

        <div className="cx-surface p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
            Campus Pickup Details
          </p>
          <div className="mt-3 space-y-1.5 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-on-surface">
              <MapPin className="h-4 w-4 text-secondary-text" aria-hidden="true" />
              {order.pickupDetails?.location || 'Campus Meetup Point'}
            </p>
            {order.pickupDetails?.instructions && (
              <p className="text-secondary-text">{order.pickupDetails.instructions}</p>
            )}
            {order.pickupDetails?.note && (
              <p className="text-on-surface/80">Buyer Note: {order.pickupDetails.note}</p>
            )}
          </div>
        </div>
      </div>

      {/* Review Section */}
      {order.orderStatus === 'COMPLETED' && eligibility && (
        <div className="cx-surface p-6">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
            <Star className="h-4 w-4" aria-hidden="true" />
            Order Review &amp; Feedback
          </h2>

          {eligibility.alreadyReviewed ? (
            <div className="mt-3 rounded-xl border border-outline bg-background p-4 text-xs text-secondary-text">
              <p className="flex items-center gap-1.5 font-bold text-on-surface">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                You rated this order {eligibility.existingReview?.rating}/5
              </p>
              {eligibility.existingReview?.comment && (
                <p className="mt-1">{eligibility.existingReview.comment}</p>
              )}
            </div>
          ) : eligibility.eligible ? (
            <form onSubmit={handleSubmitReview} className="mt-4 space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-secondary-text">
                  Rate {eligibility.reviewee?.fullName || 'Transaction Peer'}
                </p>
                <PeekRating value={rating} onChange={setRating} size={28} activeColor="#111111" />
              </div>
              <textarea
                rows={3}
                maxLength={500}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share helpful feedback about product quality and pickup smoothness..."
                className="w-full rounded-xl border border-outline bg-background p-3 text-xs text-on-surface"
              />
              <Button type="submit" variant="primary" size="sm" isLoading={submittingReview}>
                Submit Review
              </Button>
            </form>
          ) : null}
        </div>
      )}

      {/* Status History */}
      {order.statusHistory?.length > 0 && (
        <div className="cx-surface p-6">
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-secondary-text">
            Order Timeline
          </h2>
          <ul className="mt-4 space-y-3 text-xs">
            {order.statusHistory.map((entry, idx) => (
              <li
                key={`${entry.toStatus}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-outline pb-2.5 last:border-none last:pb-0"
              >
                <div>
                  <strong className="text-on-surface">{entry.toStatus}</strong>
                  {entry.reason && <span className="ml-2 text-secondary-text">— {entry.reason}</span>}
                </div>
                <span className="tabular-nums text-secondary-text">
                  {formatISTTimestamp(entry.changedAt)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
