import { ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { DepositLedgerTimeline } from '../features/deposits/components/DepositLedgerTimeline.jsx';
import { DepositSummary } from '../features/deposits/components/DepositSummary.jsx';
import { useDepositLedgerQuery } from '../features/deposits/depositHooks.js';
import { DisputeResolution } from '../features/disputes/components/DisputeResolution.jsx';
import { DisputeStatusBadge } from '../features/disputes/components/DisputeStatusBadge.jsx';
import { DisputeTimeline } from '../features/disputes/components/DisputeTimeline.jsx';
import {
  useAdminMarkUnderReviewMutation,
  useAdminResolveDisputeMutation,
  useDisputeDetailsQuery,
} from '../features/disputes/disputeHooks.js';
import {
  useCreatePaymentRefundMutation,
  usePaymentByIdQuery,
  usePaymentRefundsQuery,
} from '../features/payments/paymentHooks.js';
import { generateIdempotencyKey } from '../features/bookings/bookingSchemas.js';
import { formatPaiseToINR } from '../utils/formatters.js';

export function AdminDisputeDetail() {
  const { id } = useParams();
  const detailQuery = useDisputeDetailsQuery(id, { isAdmin: true });
  const markReviewMutation = useAdminMarkUnderReviewMutation();
  const resolveMutation = useAdminResolveDisputeMutation();
  const refundMutation = useCreatePaymentRefundMutation();

  const dispute = detailQuery.data?.data?.dispute;
  const depositHold = detailQuery.data?.data?.depositHold;
  const bookingId = dispute?.bookingId?.id || dispute?.bookingId;
  const paymentId = depositHold?.paymentId?.id || depositHold?.paymentId;

  const ledgerQuery = useDepositLedgerQuery(bookingId, { enabled: Boolean(bookingId) });
  const paymentQuery = usePaymentByIdQuery(paymentId, { enabled: Boolean(paymentId) });
  const refundsQuery = usePaymentRefundsQuery(paymentId, { enabled: Boolean(paymentId) });
  const payment = paymentQuery.data?.data?.payment;
  const refunds = refundsQuery.data?.data?.refunds || [];
  const disputeRefundedPaise = refunds
    .filter((r) => r.reasonCategory === 'DISPUTE_SETTLEMENT' && r.status !== 'FAILED')
    .reduce((sum, r) => sum + (r.amountPaise || 0), 0);
  const remainingDisputeRefundPaise = Math.max(
    0,
    (dispute?.refundAmountPaise || 0) - disputeRefundedPaise
  );

  if (detailQuery.isLoading) {
    return <Spinner fullHeight label="Loading dispute moderation view..." />;
  }

  if (detailQuery.isError) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState
          title="Could Not Load Dispute"
          message={detailQuery.error?.message}
          onRetry={() => detailQuery.refetch()}
        />
      </div>
    );
  }

  async function handleMarkUnderReview() {
    try {
      await markReviewMutation.mutateAsync(dispute.id);
      toast.success('Dispute marked as UNDER_REVIEW.');
    } catch (error) {
      toast.error(error?.message || 'Unable to update dispute status.');
    }
  }

  async function handleResolve(payload) {
    try {
      await resolveMutation.mutateAsync({
        disputeId: dispute.id,
        ...payload,
      });
      toast.success('Dispute resolved and deposit ledger settled.');
    } catch (error) {
      toast.error(error?.message || 'Unable to resolve dispute.');
    }
  }

  async function handleDisputeGatewayRefund() {
    if (!payment?.id || remainingDisputeRefundPaise <= 0) return;
    try {
      const res = await refundMutation.mutateAsync({
        paymentId: payment.id,
        amountPaise: remainingDisputeRefundPaise,
        reasonCategory: 'DISPUTE_SETTLEMENT',
        reasonNote: `Dispute ${dispute.id} settlement refund (${dispute.resolution})`,
        idempotencyKey: generateIdempotencyKey(),
      });
      toast.success(res.message || 'Razorpay test refund initiated.');
    } catch (error) {
      toast.error(error?.message || 'Unable to trigger Razorpay test refund.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to="/admin/disputes" variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dispute Queue
        </Button>
        <DisputeStatusBadge status={dispute.status} />
      </div>

      <div className="cx-surface p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
          Dispute Moderation • {dispute.reasonCategory?.replace(/_/g, ' ')}
        </p>
        <h1 className="mt-1 font-display text-xl font-bold text-on-surface sm:text-2xl">
          {dispute.title}
        </h1>
      </div>

      {depositHold && <DepositSummary deposit={depositHold} />}

      <DisputeResolution
        dispute={dispute}
        depositHold={depositHold}
        isMarkingReview={markReviewMutation.isPending}
        isResolving={resolveMutation.isPending}
        onMarkUnderReview={handleMarkUnderReview}
        onResolve={handleResolve}
      />

      {dispute.status === 'RESOLVED' &&
        dispute.refundAmountPaise > 0 &&
        payment?.provider === 'RAZORPAY' && (
          <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-neutral-900">
                  Razorpay Test Mode Gateway Refund
                </h3>
                <p className="mt-1 text-xs text-neutral-600">
                  Approved deposit refund: {formatPaiseToINR(dispute.refundAmountPaise)} • Test
                  gateway refunded: {formatPaiseToINR(disputeRefundedPaise)}
                </p>
              </div>
              {remainingDisputeRefundPaise > 0 ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={refundMutation.isPending}
                  onClick={handleDisputeGatewayRefund}
                >
                  Issue Razorpay Test Refund ({formatPaiseToINR(remainingDisputeRefundPaise)})
                </Button>
              ) : (
                <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-bold text-neutral-800">
                  Test Refund Processed
                </span>
              )}
            </div>
          </div>
        )}

      <DisputeTimeline dispute={dispute} />

      {(ledgerQuery.data?.data?.entries || []).length > 0 && (
        <div className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
          <h3 className="font-display text-lg font-bold text-neutral-900">
            Deposit Ledger Audit Trail
          </h3>
          <DepositLedgerTimeline entries={ledgerQuery.data.data.entries} />
        </div>
      )}
    </div>
  );
}
