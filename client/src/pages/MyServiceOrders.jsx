import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Briefcase, CreditCard, ShoppingBag, XCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { ServiceOrderCard } from '../features/serviceOrders/components/ServiceOrderCard.jsx';
import {
  useCancelServiceOrderMutation,
  useMyServiceOrdersQuery,
} from '../features/serviceOrders/serviceOrderHooks.js';
import {
  SERVICE_ORDER_STATUS_OPTIONS,
  cancelServiceOrderFormSchema,
} from '../features/serviceOrders/serviceOrderSchemas.js';
import { ServicePagination } from '../features/services/components/ServicePagination.jsx';

export function MyServiceOrders() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [cancellingId, setCancellingId] = useState(null);

  const ordersQuery = useMyServiceOrdersQuery({ status: statusFilter, page, limit: 10 });
  const cancelMutation = useCancelServiceOrderMutation();

  const cancelForm = useForm({
    resolver: zodResolver(cancelServiceOrderFormSchema),
    defaultValues: { reason: '' },
  });

  async function handleCancelSubmit(values) {
    if (!cancellingId) return;
    try {
      await cancelMutation.mutateAsync({ orderId: cancellingId, reason: values.reason });
      toast.success('Service order cancelled.');
      setCancellingId(null);
      cancelForm.reset();
    } catch (error) {
      toast.error(error?.message || 'Unable to cancel service order.');
    }
  }

  const orders = ordersQuery.data?.data?.orders || [];
  const meta = ordersQuery.data?.meta;

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-on-surface">My Service Orders</h1>
          <p className="mt-1 text-sm text-secondary-text">
            Track service requests, simulated checkouts, delivered work, revisions, and completions.
          </p>
        </div>
        <Button as={Link} to="/services" variant="primary" size="sm" className="shrink-0">
          <Briefcase className="h-4 w-4" aria-hidden="true" />
          Browse Campus Services
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {SERVICE_ORDER_STATUS_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => {
              setStatusFilter(opt.value);
              setPage(1);
            }}
            className={[
              'min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              statusFilter === opt.value
                ? 'bg-primary text-on-primary shadow-card'
                : 'border border-outline bg-surface text-secondary-text hover:bg-surface-container-low hover:text-on-surface',
            ].join(' ')}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {ordersQuery.isLoading ? (
        <Spinner fullHeight label="Loading your service orders..." />
      ) : ordersQuery.isError ? (
        <ErrorState
          title="Could Not Load Service Orders"
          message={ordersQuery.error?.message}
          onRetry={() => ordersQuery.refetch()}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No service orders found"
          description="Commission verified peer skills from the CampusX Services marketplace."
          action={
            <Button as={Link} to="/services" variant="primary" size="sm">
              Explore Campus Services
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const canCheckout = ['ACCEPTED', 'PAYMENT_PENDING'].includes(order.status);
            const canCancel = ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'].includes(order.status);

            return (
              <div key={order.id} className="space-y-2">
                <ServiceOrderCard
                  order={order}
                  viewAs="buyer"
                  actions={
                    <>
                      {canCheckout && (
                        <Button
                          as={Link}
                          to={`/dashboard/service-orders/${order.id}/checkout`}
                          variant="primary"
                          size="sm"
                        >
                          <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                          Checkout
                        </Button>
                      )}
                      {canCancel && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setCancellingId((prev) => (prev === order.id ? null : order.id));
                            cancelForm.reset();
                          }}
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </Button>
                      )}
                    </>
                  }
                />

                {cancellingId === order.id && (
                  <form
                    onSubmit={cancelForm.handleSubmit(handleCancelSubmit)}
                    className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4"
                    noValidate
                  >
                    <FormField
                      label="Cancellation Reason"
                      htmlFor={`so-cancel-${order.id}`}
                      required
                      error={cancelForm.formState.errors.reason?.message}
                    >
                      <Input
                        id={`so-cancel-${order.id}`}
                        placeholder="Explain why you are cancelling this unpaid order..."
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
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCancellingId(null)}
                      >
                        Keep Order
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}

      {meta && <ServicePagination meta={meta} onPageChange={setPage} />}
    </div>
  );
}
