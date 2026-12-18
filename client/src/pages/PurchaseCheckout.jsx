import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { generateIdempotencyKey } from '../features/bookings/bookingSchemas.js';
import { PurchaseOrderStatusBadge } from '../features/marketplace/components/PurchaseOrderStatusBadge.jsx';
import { usePurchaseOrderDetail } from '../features/marketplace/marketplaceHooks.js';
import { PaymentReceipt } from '../features/payments/components/PaymentReceipt.jsx';
import { RazorpayCheckoutPanel } from '../features/payments/components/RazorpayCheckoutPanel.jsx';
import {
  createCheckoutPaymentsRefetchInterval,
  createCheckoutTargetRefetchInterval,
  useInitiatePurchaseCheckoutMutation,
  useMockCompletePaymentMutation,
  useMyPaymentsQuery,
} from '../features/payments/paymentHooks.js';
import { useRazorpayCheckoutFlow } from '../features/payments/useRazorpayCheckoutFlow.js';
import { useAuth } from '../hooks/useAuth.js';
import { useSocket } from '../hooks/useSocket.js';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

const MOCK_METHOD_OPTIONS = [
  { value: 'MOCK_UPI', label: 'Demo UPI (Simulated)' },
  { value: 'MOCK_CARD', label: 'Demo Campus Card (Simulated)' },
  { value: 'MOCK_NETBANKING', label: 'Demo NetBanking (Simulated)' },
  { value: 'MOCK_WALLET', label: 'Demo Campus Wallet (Simulated)' },
];

export function PurchaseCheckout() {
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
            extractStatus: (data) => data?.data?.order?.orderStatus,
          })
        : false,
    [shouldFallbackPoll]
  );

  const paymentsQuery = useMyPaymentsQuery(
    { purchaseOrderId: id, limit: 10 },
    { enabled: Boolean(id), refetchInterval: paymentsRefetchInterval }
  );
  const cachedPayments = paymentsQuery.data?.data || [];
  const hasOpenCachedPayment = cachedPayments.some((p) =>
    ['CREATED', 'INITIATED', 'PENDING', 'AUTHORIZED'].includes(p.status)
  );
  const orderQuery = usePurchaseOrderDetail(id, {
    refetchInterval: hasOpenCachedPayment ? false : targetRefetchInterval,
  });

  const initiateMutation = useInitiatePurchaseCheckoutMutation();
  const completeMutation = useMockCompletePaymentMutation();

  const [selectedMethod, setSelectedMethod] = useState('MOCK_UPI');
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState(() =>
    generateIdempotencyKey()
  );
  const [latestCompletedResult, setLatestCompletedResult] = useState(null);

  const order = orderQuery.data?.data?.order;
  const hasSettledPayment = cachedPayments.some((p) =>
    ['SUCCEEDED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status)
  );

  useEffect(() => {
    if (hasSettledPayment && order?.orderStatus === 'PENDING_PAYMENT') {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders', 'detail', id] });
    }
  }, [hasSettledPayment, order?.orderStatus, id, queryClient]);

  const razorpayFlow = useRazorpayCheckoutFlow({
    onConfirmed: (payload) => setLatestCompletedResult(payload),
    onFailed: () => setCheckoutIdempotencyKey(generateIdempotencyKey()),
  });

  if (orderQuery.isLoading || paymentsQuery.isLoading) {
    return <Spinner fullHeight label="Loading purchase checkout..." />;
  }

  if (orderQuery.isError || !order) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState
          title="Could Not Load Order Checkout"
          message={orderQuery.error?.message || 'Purchase order could not be loaded.'}
          onRetry={() => orderQuery.refetch()}
        />
      </div>
    );
  }

  const activeOpenPayment =
    cachedPayments.find((p) => ['CREATED', 'INITIATED', 'PENDING', 'AUTHORIZED'].includes(p.status)) ||
    null;
  const succeededPayment =
    latestCompletedResult?.payment?.status === 'SUCCEEDED'
      ? latestCompletedResult.payment
      : cachedPayments.find((p) =>
          ['SUCCEEDED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status)
        );
  const isRazorpayActive =
    razorpayFlow.checkoutConfig?.provider === 'RAZORPAY' ||
    activeOpenPayment?.provider === 'RAZORPAY';

  const buyerId = order.buyer?.id || order.buyerId;
  const isBuyer = user && String(buyerId) === String(user.id);
  const firstItem = order.items?.[0];

  async function handleInitiate(method) {
    try {
      const res = await initiateMutation.mutateAsync({
        purchaseOrderId: order.id,
        paymentMethod: method || selectedMethod,
        idempotencyKey: checkoutIdempotencyKey,
      });
      if (res?.data?.checkout?.provider === 'RAZORPAY') {
        await razorpayFlow.openRazorpayModal(res.data.checkout);
      } else {
        toast.success(res.message || 'Demo checkout session ready.');
      }
    } catch (err) {
      toast.error(err?.message || 'Unable to start purchase checkout.');
    }
  }

  async function handleCompleteMock(paymentId, outcome) {
    try {
      const res = await completeMutation.mutateAsync({
        paymentId,
        outcome,
        failureReason: outcome === 'FAILED' ? 'Simulated decline by buyer in demo mode' : '',
      });
      if (res.data?.payment?.status === 'SUCCEEDED') {
        setLatestCompletedResult(res.data);
        toast.success('Simulated payment confirmed! Order is now CONFIRMED.');
      } else {
        setCheckoutIdempotencyKey(generateIdempotencyKey());
        toast.error('Simulated payment failed. Stock reservation stays open while unexpired.');
      }
    } catch (err) {
      toast.error(err?.message || 'Unable to complete mock checkout.');
    }
  }

  return (
    <div className="cx-enter mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to={`/dashboard/purchase-orders/${order.id}`} variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Order Tracking
        </Button>
        <PurchaseOrderStatusBadge status={order.orderStatus} />
      </div>

      <div className="cx-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-semibold text-primary">{order.orderNumber}</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-on-surface">
              {firstItem?.title || 'Marketplace Purchase'}
            </h1>
            <p className="mt-1 text-xs text-secondary-text">
              Quantity: <strong className="text-on-surface">{firstItem?.quantity || 1}</strong> •
              Seller:{' '}
              <strong className="text-on-surface">
                {order.sellerType === 'COLLEGE'
                  ? order.storeNameSnapshot || 'Official College Store'
                  : order.seller?.fullName || 'Verified Student'}
              </strong>
            </p>
          </div>

          <div className="text-right tabular-nums">
            <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
              Order Total
            </p>
            <p className="text-2xl font-extrabold text-on-surface">
              {formatPaiseToINR(order.totalPaise, { compactWholeRupees: true })}
            </p>
          </div>
        </div>

        {order.reservationExpiresAt && order.orderStatus === 'PENDING_PAYMENT' && (
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-outline bg-background px-3 py-1.5 text-xs text-secondary-text">
            <Clock className="h-3.5 w-3.5 text-on-surface" aria-hidden="true" />
            Stock Reservation Expires (IST): {formatISTTimestamp(order.reservationExpiresAt)}
          </div>
        )}
      </div>

      {!isBuyer ? (
        <EmptyState
          icon={ShoppingBag}
          title="Buyer Checkout Only"
          description="Only the student who created this purchase order can initiate payment."
        />
      ) : succeededPayment || ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED'].includes(order.orderStatus) ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-outline bg-surface p-5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-on-surface" aria-hidden="true" />
            <div className="space-y-1 text-sm">
              <p className="font-bold text-on-surface">Order Confirmed (Test Mode)</p>
              <p className="text-xs text-secondary-text">
                Your simulated payment succeeded and inventory is allocated. Track pickup readiness on
                your order page.
              </p>
            </div>
          </div>
          {succeededPayment && <PaymentReceipt payment={succeededPayment} />}
          <Button as={Link} to={`/dashboard/purchase-orders/${order.id}`} variant="primary">
            View Purchase Order Details
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ) : order.orderStatus !== 'PENDING_PAYMENT' ? (
        <EmptyState
          icon={ShoppingBag}
          title={`Order is ${order.orderStatus}`}
          description="This order is no longer awaiting payment."
        />
      ) : isRazorpayActive ? (
        <RazorpayCheckoutPanel
          payment={activeOpenPayment}
          amountPaise={order.totalPaise}
          summaryRows={[
            {
              label: `${firstItem?.title || 'Item'} × ${firstItem?.quantity || 1}`,
              amountPaise: order.totalPaise,
            },
          ]}
          modalNotice={razorpayFlow.modalNotice}
          authorizedNotice={razorpayFlow.authorizedNotice}
          isOpeningModal={razorpayFlow.isOpeningModal}
          isInitiating={initiateMutation.isPending}
          isVerifying={razorpayFlow.isVerifying}
          isCheckingStatus={razorpayFlow.isCheckingStatus}
          onPayWithRazorpay={() => handleInitiate()}
          onRefreshStatus={() =>
            activeOpenPayment && razorpayFlow.refreshPaymentStatus(activeOpenPayment.id)
          }
        />
      ) : (
        <div className="cx-glass space-y-5 rounded-xl p-6 shadow-card">
          <div className="rounded-xl border border-outline bg-background p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-on-surface" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-on-surface">
                  CAMPUSX TEST MODE / DEMO CHECKOUT
                </p>
                <p className="text-xs leading-relaxed text-secondary-text">
                  Test Mode only — no real money, UPI debit, or card charge will occur.
                </p>
              </div>
            </div>
          </div>

          {!activeOpenPayment ? (
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-text">
                  Select Simulated Method
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MOCK_METHOD_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSelectedMethod(opt.value)}
                      className={[
                        'rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors',
                        selectedMethod === opt.value
                          ? 'border-primary bg-primary text-on-primary'
                          : 'border-outline bg-surface text-on-surface',
                      ].join(' ')}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <Button
                type="button"
                variant="primary"
                className="w-full"
                isLoading={initiateMutation.isPending}
                onClick={() => handleInitiate(selectedMethod)}
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                Initiate Test Payment ({formatPaiseToINR(order.totalPaise, { compactWholeRupees: true })})
              </Button>
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border border-outline bg-background p-4">
              <p className="text-xs font-semibold text-on-surface">
                Active Checkout Reference:{' '}
                <span className="font-mono">{activeOpenPayment.transactionReference}</span>
              </p>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="primary"
                  isLoading={completeMutation.isPending}
                  onClick={() => handleCompleteMock(activeOpenPayment.id, 'SUCCEEDED')}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Confirm Simulated Success
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  isLoading={completeMutation.isPending}
                  onClick={() => handleCompleteMock(activeOpenPayment.id, 'FAILED')}
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Simulate Payment Failure
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
