import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Calendar, CheckCircle2, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { formatReadableDate } from '../features/bookings/bookingDateUtils.js';
import { useBookingDetailsQuery } from '../features/bookings/bookingHooks.js';
import { generateIdempotencyKey } from '../features/bookings/bookingSchemas.js';
import { BookingStatusBadge } from '../features/bookings/components/BookingStatusBadge.jsx';
import { MockCheckout } from '../features/payments/components/MockCheckout.jsx';
import { PaymentReceipt } from '../features/payments/components/PaymentReceipt.jsx';
import { RazorpayCheckoutPanel } from '../features/payments/components/RazorpayCheckoutPanel.jsx';
import {
  createCheckoutPaymentsRefetchInterval,
  createCheckoutTargetRefetchInterval,
  useInitiateCheckoutMutation,
  useMockCompletePaymentMutation,
  useMyPaymentsQuery,
} from '../features/payments/paymentHooks.js';
import { useRazorpayCheckoutFlow } from '../features/payments/useRazorpayCheckoutFlow.js';
import { useAuth } from '../hooks/useAuth.js';
import { useSocket } from '../hooks/useSocket.js';
import { formatISTTimestamp } from '../utils/formatters.js';

export function BookingCheckout() {
  const { id } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { isConnected, hasProvider } = useSocket();
  const shouldFallbackPoll = hasProvider && !isConnected;
  const paymentsRefetchInterval = useMemo(
    () => (shouldFallbackPoll ? createCheckoutPaymentsRefetchInterval() : false),
    [shouldFallbackPoll]
  );
  const targetRefetchInterval = useMemo(
    () =>
      shouldFallbackPoll
        ? createCheckoutTargetRefetchInterval({
            extractStatus: (data) => data?.data?.booking?.status,
          })
        : false,
    [shouldFallbackPoll]
  );

  const paymentsQuery = useMyPaymentsQuery(
    { bookingId: id, limit: 10 },
    {
      enabled: Boolean(id),
      refetchInterval: paymentsRefetchInterval,
    }
  );
  const cachedPayments = paymentsQuery.data?.data || [];
  const hasOpenCachedPayment = cachedPayments.some((p) =>
    ['CREATED', 'INITIATED', 'PENDING', 'AUTHORIZED'].includes(p.status)
  );
  const bookingQuery = useBookingDetailsQuery(id, {
    refetchInterval: hasOpenCachedPayment ? false : targetRefetchInterval,
  });
  const initiateMutation = useInitiateCheckoutMutation();
  const completeMutation = useMockCompletePaymentMutation();

  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState(() =>
    generateIdempotencyKey()
  );
  const [latestCompletedResult, setLatestCompletedResult] = useState(null);

  const booking = bookingQuery.data?.data?.booking;
  const hasSettledPayment = cachedPayments.some((p) =>
    ['SUCCEEDED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status)
  );

  useEffect(() => {
    if (hasSettledPayment && booking?.status === 'PAYMENT_PENDING') {
      queryClient.invalidateQueries({ queryKey: ['booking-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['deposit-detail', id] });
    }
  }, [hasSettledPayment, booking?.status, id, queryClient]);

  const razorpayFlow = useRazorpayCheckoutFlow({
    onConfirmed: (payload) => {
      setLatestCompletedResult(payload);
    },
    onFailed: () => {
      setCheckoutIdempotencyKey(generateIdempotencyKey());
    },
  });

  if (bookingQuery.isLoading || paymentsQuery.isLoading) {
    return <Spinner fullHeight label="Loading checkout session..." />;
  }

  if (bookingQuery.isError) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState
          title="Could Not Load Checkout"
          message={bookingQuery.error?.message}
          onRetry={() => bookingQuery.refetch()}
        />
      </div>
    );
  }

  const payments = paymentsQuery.data?.data || [];
  const succeededPayment =
    latestCompletedResult?.payment?.status === 'SUCCEEDED'
      ? latestCompletedResult.payment
      : payments.find((p) =>
          ['SUCCEEDED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status)
        );
  const activeOpenPayment =
    payments.find((p) => ['CREATED', 'INITIATED', 'PENDING', 'AUTHORIZED'].includes(p.status)) ||
    null;
  const isRazorpayActive =
    razorpayFlow.checkoutConfig?.provider === 'RAZORPAY' ||
    activeOpenPayment?.provider === 'RAZORPAY';
  const isRenter = user && booking && String(booking.renterId) === String(user.id);

  async function handleInitiate(paymentMethod) {
    try {
      const res = await initiateMutation.mutateAsync({
        bookingId: booking.id,
        paymentMethod,
        idempotencyKey: checkoutIdempotencyKey,
      });
      if (res?.data?.checkout?.provider === 'RAZORPAY') {
        await razorpayFlow.openRazorpayModal(res.data.checkout);
      } else {
        toast.success(res.message || 'Demo checkout initiated.');
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to start checkout.');
    }
  }

  async function handleComplete(paymentId, outcome) {
    try {
      const res = await completeMutation.mutateAsync({
        paymentId,
        outcome,
        failureReason:
          outcome === 'FAILED' ? 'Simulated user-triggered decline on demo checkout' : '',
      });
      if (res.data?.payment?.status === 'SUCCEEDED') {
        setLatestCompletedResult(res.data);
        toast.success('Demo payment succeeded! Booking is now CONFIRMED.');
      } else {
        setCheckoutIdempotencyKey(generateIdempotencyKey());
        toast.error('Simulated payment failed. Hold remains active so you can retry.');
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to complete mock payment.');
    }
  }

  return (
    <div className="cx-enter mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to={`/dashboard/bookings/${booking.id}`} variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Booking Detail
        </Button>
        <BookingStatusBadge status={booking.status} />
      </div>

      <div className="cx-surface min-w-0 p-5 sm:p-6">
        <p className="font-mono text-xs font-semibold text-primary">{booking.bookingNumber}</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-on-surface">
          {booking.item?.title || 'Rental Checkout'}
        </h1>
        <div className="mt-3 flex flex-wrap gap-4 text-xs tabular-nums text-secondary-text">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
            {formatReadableDate(booking.startDate)} → {formatReadableDate(booking.endDate)}
          </span>
          {booking.holdExpiresAt && (
            <span>Hold Expires (IST): {formatISTTimestamp(booking.holdExpiresAt)}</span>
          )}
        </div>
      </div>

      {!isRenter ? (
        <EmptyState
          icon={Package}
          title="Renter Checkout Only"
          description="Only the student who placed this booking request can complete the simulated checkout."
        />
      ) : succeededPayment || booking.status === 'CONFIRMED' ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success-container p-5 text-on-success-container">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
            <div className="space-y-1 text-sm">
              <p className="font-bold">Reservation Confirmed & Security Deposit Recorded</p>
              <p className="text-xs text-on-success-container/90">
                Proceed to Handover Hub on your start date to scan the owner&apos;s pickup QR code.
              </p>
            </div>
          </div>
          {succeededPayment && <PaymentReceipt payment={succeededPayment} />}
          <div className="flex flex-wrap gap-3">
            <Button as={Link} to={`/dashboard/bookings/${booking.id}/handover`} variant="primary">
              Go to QR Handover Hub
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button as={Link} to="/dashboard/deposits" variant="outline">
              View Security Deposits
            </Button>
          </div>
        </div>
      ) : ['ACCEPTED', 'PAYMENT_PENDING'].includes(booking.status) ? (
        isRazorpayActive ? (
          <RazorpayCheckoutPanel
            payment={activeOpenPayment}
            amountPaise={booking.priceSnapshot?.estimatedTotalPaise ?? 0}
            summaryRows={[
              {
                label: `Rental Subtotal (${booking.rentalDays} ${
                  booking.rentalDays === 1 ? 'day' : 'days'
                })`,
                amountPaise: booking.priceSnapshot?.rentalTotalPaise ?? 0,
              },
              {
                label: 'Refundable Security Deposit (Virtual Ledger Hold)',
                amountPaise: booking.priceSnapshot?.depositPaise ?? 0,
                withShield: true,
              },
            ]}
            modalNotice={razorpayFlow.modalNotice}
            authorizedNotice={razorpayFlow.authorizedNotice}
            isOpeningModal={razorpayFlow.isOpeningModal}
            isInitiating={initiateMutation.isPending}
            isVerifying={razorpayFlow.isVerifying}
            isCheckingStatus={razorpayFlow.isCheckingStatus}
            onPayWithRazorpay={() =>
              razorpayFlow.checkoutConfig
                ? razorpayFlow.openRazorpayModal(razorpayFlow.checkoutConfig)
                : handleInitiate('RAZORPAY_CHECKOUT')
            }
            onRefreshStatus={razorpayFlow.refreshStatus}
          />
        ) : (
          <MockCheckout
            booking={booking}
            activePayment={activeOpenPayment}
            isInitiating={initiateMutation.isPending}
            isCompleting={completeMutation.isPending}
            onInitiate={handleInitiate}
            onComplete={handleComplete}
          />
        )
      ) : (
        <EmptyState
          icon={Package}
          title={`Checkout Unavailable (${booking.status})`}
          description="Simulated checkout is only available for ACCEPTED or PAYMENT_PENDING reservations."
        />
      )}
    </div>
  );
}
