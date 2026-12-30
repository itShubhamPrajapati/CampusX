import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CreditCard,
  Info,
  MapPin,
  MessageSquare,
  Package,
  QrCode,
  User,
  XCircle,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { DownloadButton } from '../components/ui/DownloadButton.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { ProgressTimeline } from '../components/ui/ProgressTimeline.jsx';
import { buildRentalTimeline } from '../components/ui/progressTimelineBuilders.js';
import { CopyTextButton } from '../components/ui/QuickActionButtons.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { documentApi } from '../features/documents/documentApi.js';
import { BookingStatusBadge } from '../features/bookings/components/BookingStatusBadge.jsx';
import { BookingStatusTimeline } from '../features/bookings/components/BookingStatusTimeline.jsx';
import { DepositSummary } from '../features/deposits/components/DepositSummary.jsx';
import { useDepositByBookingQuery } from '../features/deposits/depositHooks.js';
import { useEnsureConversationMutation } from '../features/chat/chatHooks.js';
import { ReviewForm } from '../features/reviews/components/ReviewForm.jsx';
import { useReviewEligibilityQuery } from '../features/reviews/reviewHooks.js';
import {
  formatReadableDate,
  getCampusTodayString,
} from '../features/bookings/bookingDateUtils.js';
import {
  useAcceptBookingMutation,
  useBookingDetailsQuery,
  useCancelBookingMutation,
  useRejectBookingMutation,
} from '../features/bookings/bookingHooks.js';
import { cancelBookingFormSchema } from '../features/bookings/bookingSchemas.js';
import { useAuth } from '../hooks/useAuth.js';
import { useSocket } from '../hooks/useSocket.js';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

export function BookingDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isConnected, hasProvider } = useSocket();
  const fallbackPollInterval = hasProvider && !isConnected ? 30_000 : false;
  const detailQuery = useBookingDetailsQuery(id, { refetchInterval: fallbackPollInterval });
  const acceptMutation = useAcceptBookingMutation();
  const rejectMutation = useRejectBookingMutation();
  const cancelMutation = useCancelBookingMutation();
  const ensureConversationMutation = useEnsureConversationMutation();
  const [showCancelForm, setShowCancelForm] = useState(false);

  const bookingFromCache = detailQuery.data?.data?.booking;
  const reviewEligQuery = useReviewEligibilityQuery(
    { targetType: 'RENTAL_BOOKING', bookingId: bookingFromCache?.id },
    { enabled: Boolean(bookingFromCache?.id && bookingFromCache.status === 'COMPLETED') }
  );
  const depositQuery = useDepositByBookingQuery(bookingFromCache?.id, {
    enabled: Boolean(
      bookingFromCache?.id &&
        ['CONFIRMED', 'ACTIVE', 'RETURN_REQUESTED', 'DISPUTED', 'COMPLETED'].includes(
          bookingFromCache.status
        )
    ),
    refetchInterval: fallbackPollInterval,
  });

  const cancelForm = useForm({
    resolver: zodResolver(cancelBookingFormSchema),
    defaultValues: { reason: '' },
  });

  if (detailQuery.isLoading) {
    return <Spinner fullHeight label="Loading booking details..." />;
  }

  if (detailQuery.isError) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <ErrorState
          title={
            detailQuery.error?.status === 403
              ? 'Access Denied'
              : detailQuery.error?.status === 404
                ? 'Booking Not Found'
                : 'Could Not Load Booking'
          }
          message={detailQuery.error?.message}
          onRetry={() => detailQuery.refetch()}
        />
        <div className="text-center">
          <Button as={Link} to="/dashboard/bookings" variant="outline" size="sm">
            Back to My Bookings
          </Button>
        </div>
      </div>
    );
  }

  const booking = bookingFromCache;
  const isOwner = user && String(booking.ownerId) === String(user.id);
  const isRenter = user && String(booking.renterId) === String(user.id);
  const todayLocal = getCampusTodayString(booking.timeZone);
  const canRenterCancel =
    isRenter &&
    ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'].includes(booking.status) &&
    todayLocal < booking.startDate;
  const canProceedCheckout = isRenter && ['ACCEPTED', 'PAYMENT_PENDING'].includes(booking.status);
  const hasHandoverLifecycle = [
    'CONFIRMED',
    'ACTIVE',
    'RETURN_REQUESTED',
    'DISPUTED',
    'COMPLETED',
  ].includes(booking.status);

  async function handleAccept() {
    try {
      await acceptMutation.mutateAsync(booking.id);
      toast.success('Booking request accepted.');
    } catch (error) {
      toast.error(error?.message || 'Unable to accept booking.');
    }
  }

  async function handleReject() {
    try {
      await rejectMutation.mutateAsync({ bookingId: booking.id, reason: '' });
      toast.success('Booking request rejected.');
    } catch (error) {
      toast.error(error?.message || 'Unable to reject booking.');
    }
  }

  async function handleCancelSubmit(values) {
    try {
      await cancelMutation.mutateAsync({ bookingId: booking.id, reason: values.reason });
      toast.success('Booking cancelled.');
      setShowCancelForm(false);
    } catch (error) {
      toast.error(error?.message || 'Unable to cancel booking.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          as={Link}
          to={isOwner ? '/dashboard/booking-requests' : '/dashboard/bookings'}
          variant="ghost"
          size="sm"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to {isOwner ? 'Incoming Requests' : 'My Bookings'}
        </Button>

        <div className="flex flex-wrap gap-2">
          {isOwner && booking.status === 'REQUESTED' && (
            <>
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={acceptMutation.isPending}
                onClick={handleAccept}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Accept Request
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                isLoading={rejectMutation.isPending}
                onClick={handleReject}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Reject
              </Button>
            </>
          )}

          {canProceedCheckout && (
            <Button
              as={Link}
              to={`/dashboard/bookings/${booking.id}/checkout`}
              variant="primary"
              size="sm"
            >
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              Proceed to Demo Checkout
            </Button>
          )}

          {hasHandoverLifecycle && (
            <Button
              as={Link}
              to={`/dashboard/bookings/${booking.id}/handover`}
              variant="primary"
              size="sm"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              QR Handover & Deposit Hub
            </Button>
          )}

          {booking.sellerType !== 'COLLEGE' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={ensureConversationMutation.isPending}
              onClick={async () => {
                try {
                  const res = await ensureConversationMutation.mutateAsync({
                    contextType: 'BOOKING',
                    bookingId: booking.id,
                  });
                  const convId = res?.data?.conversation?.id;
                  if (convId) navigate(`/dashboard/messages/${convId}`);
                } catch (err) {
                  toast.error(err?.message || 'Unable to open chat.');
                }
              }}
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              Message {isOwner ? 'Renter' : 'Owner'}
            </Button>
          )}

          {(isOwner ? booking.renter?.id : booking.owner?.id) && (
            <Button
              as={Link}
              to={`/profile/${isOwner ? booking.renter.id : booking.owner.id}`}
              variant="ghost"
              size="sm"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              Peer Profile
            </Button>
          )}

          <CopyTextButton
            value={booking.bookingNumber}
            label="Copy Booking ID"
            toastMessage="Booking ID copied."
          />

          <DownloadButton
            label="Download Booking Summary"
            variant="outline"
            onDownload={() => documentApi.downloadBookingPdf(booking.id, booking.bookingNumber)}
          />

          {canRenterCancel && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setShowCancelForm((prev) => !prev)}
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Cancel Booking
            </Button>
          )}
        </div>
      </div>

      {showCancelForm && (
        <form
          onSubmit={cancelForm.handleSubmit(handleCancelSubmit)}
          className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4"
          noValidate
        >
          <FormField
            label="Cancellation Reason"
            htmlFor="detail-cancel-reason"
            required
            error={cancelForm.formState.errors.reason?.message}
          >
            <Input
              id="detail-cancel-reason"
              placeholder="Explain why you are cancelling this booking"
              error={Boolean(cancelForm.formState.errors.reason)}
              {...cancelForm.register('reason')}
            />
          </FormField>
          <div className="flex gap-2">
            <Button
              type="submit"
              variant="danger"
              size="sm"
              isLoading={cancelMutation.isPending}
            >
              Confirm Cancellation
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowCancelForm(false)}>
              Close
            </Button>
          </div>
        </form>
      )}

      <ProgressTimeline
        title="Rental Progress"
        {...buildRentalTimeline(booking, depositQuery.data?.data?.depositHold?.status || null)}
      />

      <div className="cx-surface min-w-0 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline pb-4">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold text-primary">
              {booking.bookingNumber}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-on-surface">
              {booking.item?.title || 'Rental Item'}
            </h1>
          </div>
          <BookingStatusBadge status={booking.status} />
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-xl bg-neutral-50 p-4 text-sm">
            <div className="flex items-center gap-2 font-semibold text-neutral-900">
              <Calendar className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Schedule ({booking.timeZone})
            </div>
            <p className="text-xs text-neutral-700">
              {formatReadableDate(booking.startDate)} → {formatReadableDate(booking.endDate)} (
              <strong>
                {booking.rentalDays} {booking.rentalDays === 1 ? 'day' : 'days'}
              </strong>
              )
            </p>
            <p className="text-xs text-neutral-500">
              Hold Expires (IST): {formatISTTimestamp(booking.holdExpiresAt)}
            </p>
            {booking.item?.pickupLocation && (
              <p className="inline-flex items-center gap-1.5 text-xs text-neutral-600">
                <MapPin className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
                Pickup: {booking.item.pickupLocation}
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-xl bg-neutral-50 p-4 text-xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
              <User className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Parties
            </div>
            <p className="text-neutral-700">
              Owner: <strong>{booking.owner?.fullName}</strong>
            </p>
            <p className="text-neutral-700">
              Renter: <strong>{booking.renter?.fullName}</strong>
            </p>
            <Link
              to={`/rentals/${booking.itemId}`}
              className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              View Rental Listing
            </Link>
          </div>
        </div>

        {/* Immutable Price Snapshot */}
        <div className="mt-5 rounded-xl border border-brand-100 bg-brand-50/40 p-4">
          <h3 className="font-display text-sm font-bold text-neutral-900">
            Agreed Price Snapshot ({booking.priceSnapshot?.pricingMethod?.replace(/_/g, ' ')})
          </h3>
          <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-neutral-500">Rental Subtotal</dt>
              <dd className="mt-0.5 text-base font-bold text-neutral-900">
                {formatPaiseToINR(booking.priceSnapshot?.rentalTotalPaise, {
                  compactWholeRupees: true,
                })}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-500">Security Deposit</dt>
              <dd className="mt-0.5 text-base font-bold text-neutral-900">
                {formatPaiseToINR(booking.priceSnapshot?.depositPaise, {
                  compactWholeRupees: true,
                })}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-500">Estimated Total</dt>
              <dd className="mt-0.5 text-base font-extrabold text-brand-700">
                {formatPaiseToINR(booking.priceSnapshot?.estimatedTotalPaise, {
                  compactWholeRupees: true,
                })}
              </dd>
            </div>
          </dl>
        </div>

        {(booking.cancellationReason || booking.rejectionReason) && (
          <div className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs text-neutral-700">
            <strong>{booking.status === 'CANCELLED' ? 'Cancellation' : 'Rejection'} Reason:</strong>{' '}
            {booking.cancellationReason || booking.rejectionReason}
          </div>
        )}

        {(booking.status === 'ACCEPTED' || booking.status === 'PAYMENT_PENDING') && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-800">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isRenter
                  ? 'Owner approved this reservation. Complete the CampusX Demo Checkout before hold expiry to confirm your booking.'
                  : 'Reservation approved. Waiting for the renter to complete simulated demo checkout.'}
              </span>
            </div>
            {canProceedCheckout && (
              <Button
                as={Link}
                to={`/dashboard/bookings/${booking.id}/checkout`}
                variant="primary"
                size="sm"
              >
                Open Demo Checkout
              </Button>
            )}
          </div>
        )}
      </div>

      {depositQuery.data?.data?.deposit && <DepositSummary deposit={depositQuery.data.data.deposit} />}

      {booking.status === 'COMPLETED' && reviewEligQuery.data?.data?.eligible && (
        <ReviewForm
          targetType="RENTAL_BOOKING"
          bookingId={booking.id}
          revieweeName={
            reviewEligQuery.data.data.reviewee?.fullName ||
            (isOwner ? booking.renter?.fullName : booking.owner?.fullName) ||
            'your peer'
          }
          onSubmitted={() => reviewEligQuery.refetch()}
        />
      )}

      {booking.status === 'COMPLETED' && reviewEligQuery.data?.data?.alreadyReviewed && (
        <div className="flex items-center justify-between rounded-2xl border border-neutral-200 bg-neutral-50/70 px-5 py-3.5 text-xs text-neutral-800">
          <span className="font-semibold">
            You already rated this completed rental ({reviewEligQuery.data.data.existingReview?.rating}
            /5).
          </span>
          <Link to="/dashboard/reviews" className="font-bold underline">
            Manage Reviews
          </Link>
        </div>
      )}

      {/* Status Timeline */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <h3 className="mb-4 font-display text-lg font-bold text-neutral-900">
          Booking Activity History
        </h3>
        <BookingStatusTimeline history={booking.statusHistory} />
      </div>
    </div>
  );
}
