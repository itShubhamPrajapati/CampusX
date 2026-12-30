import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CreditCard,
  Info,
  MessageSquare,
  RotateCcw,
  Send,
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
import { buildServiceOrderTimeline } from '../components/ui/progressTimelineBuilders.js';
import { CopyTextButton } from '../components/ui/QuickActionButtons.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { documentApi } from '../features/documents/documentApi.js';
import { RevisionRequestForm } from '../features/serviceOrders/components/RevisionRequestForm.jsx';
import { useEnsureConversationMutation } from '../features/chat/chatHooks.js';
import { ReviewForm } from '../features/reviews/components/ReviewForm.jsx';
import { useReviewEligibilityQuery } from '../features/reviews/reviewHooks.js';
import { ServiceDeliveryForm } from '../features/serviceOrders/components/ServiceDeliveryForm.jsx';
import {
  PrivateOrderFileButton,
  ServiceDeliveryViewer,
} from '../features/serviceOrders/components/ServiceDeliveryViewer.jsx';
import { ServiceOrderStatusBadge } from '../features/serviceOrders/components/ServiceOrderStatusBadge.jsx';
import { ServiceOrderTimeline } from '../features/serviceOrders/components/ServiceOrderTimeline.jsx';
import {
  useAcceptServiceOrderMutation,
  useCancelServiceOrderMutation,
  useCompleteServiceOrderMutation,
  useDeliverServiceOrderMutation,
  useRejectServiceOrderMutation,
  useRequestServiceRevisionMutation,
  useServiceOrderDetailsQuery,
} from '../features/serviceOrders/serviceOrderHooks.js';
import { cancelServiceOrderFormSchema } from '../features/serviceOrders/serviceOrderSchemas.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

export function ServiceOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const detailQuery = useServiceOrderDetailsQuery(id);
  const ensureConversationMutation = useEnsureConversationMutation();

  const orderFromCache = detailQuery.data?.data?.order;
  const reviewEligQuery = useReviewEligibilityQuery(
    { targetType: 'SERVICE_ORDER', serviceOrderId: orderFromCache?.id },
    { enabled: Boolean(orderFromCache?.id && orderFromCache.status === 'COMPLETED') }
  );

  const acceptMutation = useAcceptServiceOrderMutation();
  const rejectMutation = useRejectServiceOrderMutation();
  const cancelMutation = useCancelServiceOrderMutation();
  const deliverMutation = useDeliverServiceOrderMutation();
  const revisionMutation = useRequestServiceRevisionMutation();
  const completeMutation = useCompleteServiceOrderMutation();

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [showRevisionForm, setShowRevisionForm] = useState(false);

  const cancelForm = useForm({
    resolver: zodResolver(cancelServiceOrderFormSchema),
    defaultValues: { reason: '' },
  });

  if (detailQuery.isLoading) {
    return <Spinner fullHeight label="Loading service order details..." />;
  }

  if (detailQuery.isError) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <ErrorState
          title="Could Not Load Service Order"
          message={detailQuery.error?.message}
          onRetry={() => detailQuery.refetch()}
        />
        <Button as={Link} to="/dashboard/service-orders" variant="outline" size="sm">
          Back to My Service Orders
        </Button>
      </div>
    );
  }

  const order = orderFromCache;
  const isBuyer = user && String(order.buyerId) === String(user.id);
  const isProvider = user && String(order.providerId) === String(user.id);

  const canBuyerCancel =
    isBuyer && ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'].includes(order.status);
  const canProviderCancelUnpaid = isProvider && order.status === 'ACCEPTED';
  const canCheckout = isBuyer && ['ACCEPTED', 'PAYMENT_PENDING'].includes(order.status);
  const canProviderDeliver = isProvider && ['IN_PROGRESS', 'REVISION_REQUESTED'].includes(order.status);
  const canBuyerReviewSubmission = isBuyer && order.status === 'SUBMITTED';

  async function handleAccept() {
    try {
      await acceptMutation.mutateAsync(order.id);
      toast.success('Order accepted! Buyer can now proceed to mock checkout.');
    } catch (error) {
      toast.error(error?.message || 'Unable to accept order.');
    }
  }

  async function handleReject() {
    try {
      await rejectMutation.mutateAsync({ orderId: order.id, reason: '' });
      toast.success('Order request rejected.');
    } catch (error) {
      toast.error(error?.message || 'Unable to reject order.');
    }
  }

  async function handleCancelSubmit(values) {
    try {
      await cancelMutation.mutateAsync({ orderId: order.id, reason: values.reason });
      toast.success('Service order cancelled.');
      setShowCancelForm(false);
    } catch (error) {
      toast.error(error?.message || 'Unable to cancel order.');
    }
  }

  async function handleDeliver({ message, files }) {
    try {
      await deliverMutation.mutateAsync({ orderId: order.id, message, files });
      toast.success('Deliverables uploaded and submitted for buyer review!');
    } catch (error) {
      toast.error(error?.message || 'Unable to submit delivery.');
    }
  }

  async function handleRequestRevision(reason) {
    try {
      await revisionMutation.mutateAsync({ orderId: order.id, reason });
      toast.success('Revision requested!');
      setShowRevisionForm(false);
    } catch (error) {
      toast.error(error?.message || 'Unable to submit revision request.');
    }
  }

  async function handleApproveComplete() {
    try {
      await completeMutation.mutateAsync(order.id);
      toast.success('Order approved and marked COMPLETED!');
    } catch (error) {
      toast.error(error?.message || 'Unable to complete order.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          as={Link}
          to={isProvider ? '/dashboard/service-requests' : '/dashboard/service-orders'}
          variant="ghost"
          size="sm"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to {isProvider ? 'Incoming Service Requests' : 'My Service Orders'}
        </Button>

        <div className="flex flex-wrap gap-2">
          {isProvider && order.status === 'REQUESTED' && (
            <>
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={acceptMutation.isPending}
                onClick={handleAccept}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Accept Order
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

          {canCheckout && (
            <Button
              as={Link}
              to={`/dashboard/service-orders/${order.id}/checkout`}
              variant="primary"
              size="sm"
            >
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              Proceed to Demo Checkout
            </Button>
          )}

          {canProviderDeliver && (
            <Button
              as={Link}
              to={`/dashboard/service-orders/${order.id}/deliver`}
              variant="outline"
              size="sm"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Open Delivery Workspace
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={ensureConversationMutation.isPending}
            onClick={async () => {
              try {
                const res = await ensureConversationMutation.mutateAsync({
                  contextType: 'SERVICE_ORDER',
                  serviceOrderId: order.id,
                });
                const convId = res?.data?.conversation?.id;
                if (convId) navigate(`/dashboard/messages/${convId}`);
              } catch (err) {
                toast.error(err?.message || 'Unable to open chat.');
              }
            }}
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            Message {isProvider ? 'Buyer' : 'Provider'}
          </Button>

          {(isProvider ? order.buyer?.id : order.provider?.id) && (
            <Button
              as={Link}
              to={`/profile/${isProvider ? order.buyer.id : order.provider.id}`}
              variant="ghost"
              size="sm"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              Peer Profile
            </Button>
          )}

          <CopyTextButton
            value={order.orderNumber}
            label="Copy Order ID"
            toastMessage="Service order ID copied."
          />

          <DownloadButton
            label="Download Service Order Summary"
            variant="outline"
            onDownload={() => documentApi.downloadServiceOrderPdf(order.id, order.orderNumber)}
          />

          {(canBuyerCancel || canProviderCancelUnpaid) && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setShowCancelForm((prev) => !prev)}
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Cancel Order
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
            htmlFor="so-detail-cancel-reason"
            required
            error={cancelForm.formState.errors.reason?.message}
          >
            <Input
              id="so-detail-cancel-reason"
              placeholder="Explain why you are cancelling this unpaid service order"
              {...cancelForm.register('reason')}
            />
          </FormField>
          <div className="flex gap-2">
            <Button type="submit" variant="danger" size="sm" isLoading={cancelMutation.isPending}>
              Confirm Cancellation
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowCancelForm(false)}>
              Close
            </Button>
          </div>
        </form>
      )}

      <ProgressTimeline
        title="Service Order Progress"
        {...buildServiceOrderTimeline(order)}
      />

      {/* Main Card */}
      <div className="cx-surface min-w-0 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline pb-4">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold text-primary">{order.orderNumber}</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-on-surface">
              {order.serviceTitleSnapshot}
            </h1>
          </div>
          <ServiceOrderStatusBadge status={order.status} />
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl bg-neutral-50 p-4 text-xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
              <Calendar className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Order Terms & Timeline
            </div>
            <p className="text-neutral-700">
              Agreed Price (Immutable):{' '}
              <strong>
                {formatPaiseToINR(order.priceSnapshot?.totalPaise, { compactWholeRupees: true })}
              </strong>{' '}
              (SIMULATED)
            </p>
            <p className="text-neutral-700">
              Delivery SLA: <strong>{order.deliveryDaysSnapshot} day(s)</strong>
            </p>
            <p className="text-neutral-700">
              Revisions Used:{' '}
              <strong>
                {order.revisionCount} / {order.revisionsAllowedSnapshot}
              </strong>{' '}
              ({order.revisionsRemaining} remaining)
            </p>
            {order.expectedDeliveryAt && (
              <p className="text-neutral-600">
                Expected Delivery (IST): {formatISTTimestamp(order.expectedDeliveryAt)}
              </p>
            )}
            {order.holdExpiresAt && (
              <p className="text-neutral-700">
                Hold Expires (IST): {formatISTTimestamp(order.holdExpiresAt)}
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-xl bg-neutral-50 p-4 text-xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
              <User className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Parties & Payment State
            </div>
            <p className="text-neutral-700">
              Buyer: <strong>{order.buyer?.fullName}</strong>
            </p>
            <p className="text-neutral-700">
              Provider: <strong>{order.provider?.fullName}</strong>
            </p>
            <p className="text-neutral-700">
              Payment State:{' '}
              <strong>
                {order.paidAt
                  ? `SIMULATED SUCCEEDED (${formatISTTimestamp(order.paidAt)})`
                  : 'Not Paid Yet'}
              </strong>
            </p>
            <Link
              to={`/services/${order.serviceId}`}
              className="inline-block font-semibold text-brand-700 hover:underline"
            >
              View Service Listing →
            </Link>
          </div>
        </div>

        {/* Requirements */}
        <div className="mt-5 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <h3 className="font-display text-sm font-bold text-neutral-900">Buyer Requirements</h3>
          <p className="whitespace-pre-line text-sm text-neutral-700">
            {order.requirements?.description}
          </p>
          {order.requirements?.referenceFiles?.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold text-neutral-600">Reference Attachments</p>
              {order.requirements.referenceFiles.map((file) => (
                <PrivateOrderFileButton key={file.fileId} orderId={order.id} file={file} />
              ))}
            </div>
          )}
        </div>

        {order.paidAt && !['COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(order.status) && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Paid service orders cannot be arbitrarily self-cancelled (academic demo uses simulated
              payments with no automatic refunds). Report exceptional disputes through CampusX
              support.
            </span>
          </div>
        )}
      </div>

      {/* Buyer Review & Approval Controls */}
      {canBuyerReviewSubmission && (
        <div className="space-y-4 rounded-2xl border border-neutral-200 bg-neutral-50/50 p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-neutral-900">
                Review Submitted Deliverables
              </h3>
              <p className="text-xs text-neutral-600">
                Download and inspect the attached work below before approving completion or
                requesting a revision.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={order.revisionsRemaining <= 0}
                onClick={() => setShowRevisionForm((prev) => !prev)}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Request Revision ({order.revisionsRemaining} left)
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={completeMutation.isPending}
                onClick={handleApproveComplete}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Approve & Complete Order
              </Button>
            </div>
          </div>

          {showRevisionForm && (
            <RevisionRequestForm
              revisionsAllowed={order.revisionsAllowedSnapshot}
              revisionCount={order.revisionCount}
              isSubmitting={revisionMutation.isPending}
              onSubmitRevision={handleRequestRevision}
              onCancel={() => setShowRevisionForm(false)}
            />
          )}
        </div>
      )}

      {/* Provider Inline Delivery Form */}
      {canProviderDeliver && (
        <ServiceDeliveryForm isSubmitting={deliverMutation.isPending} onSubmitDelivery={handleDeliver} />
      )}

      {/* Delivery Versions */}
      <div className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <h3 className="font-display text-lg font-bold text-neutral-900">
          Delivery History ({order.deliveryHistory?.length || 0})
        </h3>
        <ServiceDeliveryViewer orderId={order.id} deliveryHistory={order.deliveryHistory} />
      </div>

      {/* Revisions */}
      {order.revisionHistory?.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
          <h3 className="font-display text-lg font-bold text-neutral-900">
            Revision History ({order.revisionHistory.length} / {order.revisionsAllowedSnapshot})
          </h3>
          <div className="space-y-2.5">
            {order.revisionHistory.map((rev, idx) => (
              <div
                key={rev.id || idx}
                className="rounded-xl border border-neutral-200 bg-neutral-50/40 p-3.5 text-xs"
              >
                <div className="flex justify-between text-neutral-500">
                  <strong className="text-neutral-800">Revision #{idx + 1}</strong>
                  <span>{formatISTTimestamp(rev.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm text-neutral-800">{rev.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Timeline */}
      {order.status === 'COMPLETED' && reviewEligQuery.data?.data?.eligible && (
        <ReviewForm
          targetType="SERVICE_ORDER"
          serviceOrderId={order.id}
          revieweeName={
            reviewEligQuery.data.data.reviewee?.fullName ||
            (isProvider ? order.buyer?.fullName : order.provider?.fullName) ||
            'your peer'
          }
          onSubmitted={() => reviewEligQuery.refetch()}
        />
      )}

      {order.status === 'COMPLETED' && reviewEligQuery.data?.data?.alreadyReviewed && (
        <div className="flex items-center justify-between rounded-2xl border border-neutral-200 bg-neutral-50/70 px-5 py-3.5 text-xs text-neutral-800">
          <span className="font-semibold">
            You already rated this completed service order (
            {reviewEligQuery.data.data.existingReview?.rating}/5).
          </span>
          <Link to="/dashboard/reviews" className="font-bold underline">
            Manage Reviews
          </Link>
        </div>
      )}

      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <h3 className="mb-4 font-display text-lg font-bold text-neutral-900">
          Order Activity History
        </h3>
        <ServiceOrderTimeline history={order.statusHistory} />
      </div>
    </div>
  );
}
