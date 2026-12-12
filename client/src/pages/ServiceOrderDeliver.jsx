import { ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { ServiceDeliveryForm } from '../features/serviceOrders/components/ServiceDeliveryForm.jsx';
import { ServiceDeliveryViewer } from '../features/serviceOrders/components/ServiceDeliveryViewer.jsx';
import { ServiceOrderStatusBadge } from '../features/serviceOrders/components/ServiceOrderStatusBadge.jsx';
import {
  useDeliverServiceOrderMutation,
  useServiceOrderDetailsQuery,
} from '../features/serviceOrders/serviceOrderHooks.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp } from '../utils/formatters.js';

export function ServiceOrderDeliver() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const detailQuery = useServiceOrderDetailsQuery(id);
  const deliverMutation = useDeliverServiceOrderMutation();

  if (detailQuery.isLoading) {
    return <Spinner fullHeight label="Loading delivery workspace..." />;
  }

  if (detailQuery.isError) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState
          title="Could Not Load Order"
          message={detailQuery.error?.message}
          onRetry={() => detailQuery.refetch()}
        />
      </div>
    );
  }

  const order = detailQuery.data?.data?.order;
  const isProvider = user && String(order.providerId) === String(user.id);
  const canDeliver = isProvider && ['IN_PROGRESS', 'REVISION_REQUESTED'].includes(order.status);

  async function handleDeliver({ message, files }) {
    try {
      await deliverMutation.mutateAsync({ orderId: order.id, message, files });
      toast.success('Work delivered! Order is now awaiting buyer review.');
      navigate(`/dashboard/service-orders/${order.id}`);
    } catch (error) {
      toast.error(error?.message || 'Unable to submit delivery.');
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to={`/dashboard/service-orders/${order.id}`} variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Order Detail
        </Button>
        <ServiceOrderStatusBadge status={order.status} />
      </div>

      <div className="rounded-xl border border-outline bg-surface p-6">
        <p className="font-mono text-xs font-semibold text-primary">{order.orderNumber}</p>
        <h2 className="mt-1 font-display text-2xl font-bold text-on-surface">
          Deliver Work — {order.serviceTitleSnapshot}
        </h2>
        <p className="mt-2 rounded-lg border border-outline bg-background p-3 text-xs text-on-surface/85">
          <strong>Buyer Requirements:</strong> {order.requirements?.description}
        </p>
      </div>

      {order.revisionHistory?.length > 0 && (
        <div className="rounded-xl border border-warning/30 bg-warning-container/60 p-5 text-xs">
          <p className="font-bold text-on-warning-container">Latest Revision Request</p>
          <p className="mt-1 text-sm text-on-surface">
            {order.revisionHistory[order.revisionHistory.length - 1].reason}
          </p>
          <p className="mt-1 text-secondary-text">
            Requested: {formatISTTimestamp(order.revisionHistory[order.revisionHistory.length - 1].createdAt)}
          </p>
        </div>
      )}

      {!canDeliver ? (
        <EmptyState
          title={`Delivery Not Available (${order.status})`}
          description="Only the assigned provider can submit deliverables while the order is IN_PROGRESS or REVISION_REQUESTED."
        />
      ) : (
        <ServiceDeliveryForm isSubmitting={deliverMutation.isPending} onSubmitDelivery={handleDeliver} />
      )}

      {order.deliveryHistory?.length > 0 && (
        <div className="space-y-3 rounded-xl border border-outline bg-surface p-6">
          <h3 className="font-display text-base font-bold text-on-surface">
            Previous Delivery Submissions
          </h3>
          <ServiceDeliveryViewer orderId={order.id} deliveryHistory={order.deliveryHistory} />
        </div>
      )}
    </div>
  );
}
