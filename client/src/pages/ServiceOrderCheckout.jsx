import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Package,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { generateIdempotencyKey } from '../features/bookings/bookingSchemas.js';
import { PaymentReceipt } from '../features/payments/components/PaymentReceipt.jsx';
import { RazorpayCheckoutPanel } from '../features/payments/components/RazorpayCheckoutPanel.jsx';
import {
  createCheckoutPaymentsRefetchInterval,
  createCheckoutTargetRefetchInterval,
  useMockCompletePaymentMutation,
  useMyPaymentsQuery,
} from '../features/payments/paymentHooks.js';
import { useRazorpayCheckoutFlow } from '../features/payments/useRazorpayCheckoutFlow.js';
import { ServiceOrderStatusBadge } from '../features/serviceOrders/components/ServiceOrderStatusBadge.jsx';
import {
  useInitiateServiceOrderCheckoutMutation,
  useServiceOrderDetailsQuery,
} from '../features/serviceOrders/serviceOrderHooks.js';
import { useAuth } from '../hooks/useAuth.js';
import { useSocket } from '../hooks/useSocket.js';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

const METHOD_OPTIONS = [
  { value: 'MOCK_UPI', label: 'Demo UPI (Simulated)' },
  { value: 'MOCK_CARD', label: 'Demo Campus Card (Simulated)' },
  { value: 'MOCK_NETBANKING', label: 'Demo NetBanking (Simulated)' },
  { value: 'MOCK_WALLET', label: 'Demo Campus Wallet (Simulated)' },
];

export function ServiceOrderCheckout() {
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
            extractStatus: (data) => data?.data?.order?.status,
          })
        : false,
    [shouldFallbackPoll]
  );

  const paymentsQuery = useMyPaymentsQuery(
    { targetType: 'SERVICE_ORDER', serviceOrderId: id, limit: 10 },
    {
      enabled: Boolean(id),
      refetchInterval: paymentsRefetchInterval,
    }
  );
  const cachedPayments = paymentsQuery.data?.data || [];
  const hasOpenCachedPayment = cachedPayments.some((p) =>
    ['CREATED', 'INITIATED', 'PENDING', 'AUTHORIZED'].includes(p.status)
  );
  const orderQuery = useServiceOrderDetailsQuery(id, {
    refetchInterval: hasOpenCachedPayment ? false : targetRefetchInterval,
  });

  const initiateMutation = useInitiateServiceOrderCheckoutMutation();
  const completeMutation = useMockCompletePaymentMutation();

  const [selectedMethod, setSelectedMethod] = useState('MOCK_UPI');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [completedResult, setCompletedResult] = useState(null);

  const order = orderQuery.data?.data?.order;
  const hasSettledPayment = cachedPayments.some((p) =>
    ['SUCCEEDED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status)
  );

  useEffect(() => {
    if (hasSettledPayment && order?.status === 'PAYMENT_PENDING') {
      queryClient.invalidateQueries({ queryKey: ['service-order-detail', id] });
    }
  }, [hasSettledPayment, order?.status, id, queryClient]);

  const razorpayFlow = useRazorpayCheckoutFlow({
    onConfirmed: (payload) => {
      setCompletedResult(payload);
    },
    onFailed: () => {
      setIdempotencyKey(generateIdempotencyKey());
    },
  });

  if (orderQuery.isLoading || paymentsQuery.isLoading) {
    return <Spinner fullHeight label="Loading service checkout session..." />;
  }

  if (orderQuery.isError) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState
          title="Could Not Load Service Checkout"
          message={orderQuery.error?.message}
          onRetry={() => orderQuery.refetch()}
        />
      </div>
    );
  }

  const payments = paymentsQuery.data?.data || [];
  const succeededPayment =
    completedResult?.payment?.status === 'SUCCEEDED'
      ? completedResult.payment
      : payments.find((p) =>
          ['SUCCEEDED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status)
        );
  const activeOpenPayment =
    payments.find((p) => ['CREATED', 'INITIATED', 'PENDING', 'AUTHORIZED'].includes(p.status)) ||
    null;
  const isRazorpayActive =
    razorpayFlow.checkoutConfig?.provider === 'RAZORPAY' ||
    activeOpenPayment?.provider === 'RAZORPAY';
  const isBuyer = user && order && String(order.buyerId) === String(user.id);

  async function handleInitiate() {
    try {
      const res = await initiateMutation.mutateAsync({
        orderId: order.id,
        paymentMethod: selectedMethod,
        idempotencyKey,
      });
      if (res?.data?.checkout?.provider === 'RAZORPAY') {
        await razorpayFlow.openRazorpayModal(res.data.checkout);
      } else {
        toast.success(res.message || 'Service checkout initiated.');
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to start service checkout.');
    }
  }

  async function handleComplete(paymentId, outcome) {
    try {
      const res = await completeMutation.mutateAsync({
        paymentId,
        outcome,
        failureReason:
          outcome === 'FAILED' ? 'Simulated decline on service order demo checkout' : '',
      });
      if (res.data?.payment?.status === 'SUCCEEDED') {
        setCompletedResult(res.data);
        toast.success('SERVICE ORDER PAYMENT SIMULATED — NO REAL MONEY WAS CHARGED.');
      } else {
        setIdempotencyKey(generateIdempotencyKey());
        toast.error('Simulated payment failed. You can retry while your hold is active.');
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to complete mock service payment.');
    }
  }

  return (
    <div className="cx-enter mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to={`/dashboard/service-orders/${order.id}`} variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Order Detail
        </Button>
        <ServiceOrderStatusBadge status={order.status} />
      </div>

      <div className="cx-surface min-w-0 p-5 sm:p-6">
        <p className="font-mono text-xs font-semibold text-primary">{order.orderNumber}</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-on-surface">
          {order.serviceTitleSnapshot}
        </h1>
        <p className="mt-2 text-xs text-secondary-text">
          Provider: <strong className="text-on-surface">{order.provider?.fullName}</strong> • Delivery Window:{' '}
          <span className="tabular-nums">{order.deliveryDaysSnapshot}</span> day(s) • Revisions Included:{' '}
          <span className="tabular-nums">{order.revisionsAllowedSnapshot}</span>
        </p>
        {order.holdExpiresAt && (
          <p className="mt-1 text-xs tabular-nums text-secondary-text">
            Hold Expires (IST): {formatISTTimestamp(order.holdExpiresAt)}
          </p>
        )}
      </div>

      {!isBuyer ? (
        <EmptyState
          icon={Package}
          title="Buyer Checkout Only"
          description="Only the student who requested this service order can complete simulated checkout."
        />
      ) : succeededPayment ||
        ['IN_PROGRESS', 'SUBMITTED', 'REVISION_REQUESTED', 'COMPLETED'].includes(order.status) ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success-container p-5 text-on-success-container">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-on-success-container">
                SERVICE ORDER PAYMENT SIMULATED
              </p>
              <p className="text-sm font-bold">NO REAL MONEY WAS CHARGED.</p>
              <p className="text-xs text-on-success-container/90">
                The service provider can now begin working on your requirements and upload private
                deliverables.
              </p>
            </div>
          </div>
          {succeededPayment && <PaymentReceipt payment={succeededPayment} />}
          <Button as={Link} to={`/dashboard/service-orders/${order.id}`} variant="primary">
            Open Service Order Workspace
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ) : ['ACCEPTED', 'PAYMENT_PENDING'].includes(order.status) ? (
        isRazorpayActive ? (
          <RazorpayCheckoutPanel
            payment={activeOpenPayment}
            amountPaise={order.priceSnapshot?.totalPaise ?? 0}
            summaryRows={[
              {
                label: 'Authoritative Service Price',
                amountPaise: order.priceSnapshot?.servicePricePaise ?? order.priceSnapshot?.totalPaise ?? 0,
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
                : handleInitiate()
            }
            onRefreshStatus={razorpayFlow.refreshStatus}
          />
        ) : (
          <div className="cx-glass space-y-5 rounded-xl p-6 shadow-card">
            <div className="rounded-xl border border-warning/30 bg-warning-container p-4 text-on-warning-container">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-on-warning-container">
                    CAMPUSX DEMO PAYMENT SYSTEM
                  </p>
                  <p className="text-sm font-bold">DEMO SIMULATION – NO REAL MONEY WILL BE CHARGED</p>
                  <p className="text-xs text-on-warning-container/90">
                    Service orders reuse the CampusX mock checkout gateway with immutable order pricing
                    and no security deposit hold.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-outline bg-background p-4 text-sm font-bold">
              <span className="text-on-surface">Authoritative Service Price</span>
              <span className="text-lg tabular-nums text-primary">
                {formatPaiseToINR(order.priceSnapshot?.totalPaise, { compactWholeRupees: true })}
              </span>
            </div>

            {!activeOpenPayment ? (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="service-payment-method"
                    className="block text-xs font-semibold uppercase tracking-wide text-secondary-text"
                  >
                    Simulated Payment Method
                  </label>
                  <select
                    id="service-payment-method"
                    value={selectedMethod}
                    onChange={(e) => setSelectedMethod(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-outline-variant bg-surface px-3.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  >
                    {METHOD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  isLoading={initiateMutation.isPending}
                  onClick={handleInitiate}
                  className="w-full"
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  Start Demo Service Checkout (
                  {formatPaiseToINR(order.priceSnapshot?.totalPaise, { compactWholeRupees: true })})
                </Button>
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-primary/25 bg-primary-container/50 p-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-on-primary-container">
                    Active Demo Service Checkout
                  </p>
                  <p className="font-mono text-xs text-on-surface">
                    {activeOpenPayment.providerPaymentId} • {activeOpenPayment.paymentMethod}
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="primary"
                    isLoading={completeMutation.isPending}
                    onClick={() => handleComplete(activeOpenPayment.id, 'SUCCEEDED')}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Simulate Successful Payment
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    isLoading={completeMutation.isPending}
                    onClick={() => handleComplete(activeOpenPayment.id, 'FAILED')}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Simulate Failed Payment
                  </Button>
                </div>
              </div>
            )}
          </div>
        )
      ) : (
        <EmptyState
          icon={Package}
          title={`Checkout Unavailable (${order.status})`}
          description="Service checkout is only open for ACCEPTED or PAYMENT_PENDING orders."
        />
      )}
    </div>
  );
}
