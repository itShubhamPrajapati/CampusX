import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Inbox, Send, XCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { ServiceOrderCard } from '../features/serviceOrders/components/ServiceOrderCard.jsx';
import {
  useAcceptServiceOrderMutation,
  useReceivedServiceOrdersQuery,
  useRejectServiceOrderMutation,
} from '../features/serviceOrders/serviceOrderHooks.js';
import { SERVICE_ORDER_STATUS_OPTIONS } from '../features/serviceOrders/serviceOrderSchemas.js';
import { ServicePagination } from '../features/services/components/ServicePagination.jsx';
import { formatPaiseToINR } from '../utils/formatters.js';

const rejectSchema = z.object({
  reason: z.string().trim().max(500).optional().default(''),
});

export function IncomingServiceRequests() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [rejectingId, setRejectingId] = useState(null);

  const requestsQuery = useReceivedServiceOrdersQuery({ status: statusFilter, page, limit: 10 });
  const completedSummaryQuery = useReceivedServiceOrdersQuery({ status: 'COMPLETED', page: 1, limit: 50 });
  const acceptMutation = useAcceptServiceOrderMutation();
  const rejectMutation = useRejectServiceOrderMutation();

  const rejectForm = useForm({
    resolver: zodResolver(rejectSchema),
    defaultValues: { reason: '' },
  });

  const orders = requestsQuery.data?.data?.orders || [];
  const meta = requestsQuery.data?.meta;

  const completedOrders = completedSummaryQuery.data?.data?.orders || [];
  const simulatedCompletedTotalPaise = completedOrders.reduce(
    (sum, item) => sum + (item.priceSnapshot?.totalPaise ?? 0),
    0
  );

  async function handleAccept(orderId) {
    try {
      await acceptMutation.mutateAsync(orderId);
      toast.success('Order accepted! Waiting for buyer simulated checkout.');
    } catch (error) {
      toast.error(error?.message || 'Unable to accept service order.');
    }
  }

  async function handleRejectSubmit(values) {
    if (!rejectingId) return;
    try {
      await rejectMutation.mutateAsync({ orderId: rejectingId, reason: values.reason });
      toast.success('Service order declined.');
      setRejectingId(null);
      rejectForm.reset();
    } catch (error) {
      toast.error(error?.message || 'Unable to decline order.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
          <h2 className="font-display text-2xl font-bold text-neutral-900">
            Incoming Service Requests
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            Review buyer requirements, accept new work, submit private deliverables, and handle
            revisions.
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-neutral-50/50 p-6 shadow-card">
          <p className="text-xs font-bold uppercase tracking-wide text-neutral-800">
            Completed Service Order Value (SIMULATED)
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-neutral-900">
            {formatPaiseToINR(simulatedCompletedTotalPaise, { compactWholeRupees: true })}
          </p>
          <p className="mt-1 text-[11px] text-neutral-800">
            {completedOrders.length} completed order(s) • Demo simulation only — no bank payouts.
          </p>
        </div>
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
              'rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors',
              statusFilter === opt.value
                ? 'bg-brand-700 text-white'
                : 'border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50',
            ].join(' ')}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {requestsQuery.isLoading ? (
        <Spinner fullHeight label="Loading incoming service requests..." />
      ) : requestsQuery.isError ? (
        <ErrorState
          title="Could Not Load Incoming Requests"
          message={requestsQuery.error?.message}
          onRetry={() => requestsQuery.refetch()}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No incoming service orders"
          description="When verified students request one of your active campus services, it will appear here."
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="space-y-2">
              <ServiceOrderCard
                order={order}
                viewAs="provider"
                actions={
                  order.status === 'REQUESTED' ? (
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={acceptMutation.isPending && acceptMutation.variables === order.id}
                        onClick={() => handleAccept(order.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Accept
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setRejectingId((prev) => (prev === order.id ? null : order.id));
                          rejectForm.reset();
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </Button>
                    </>
                  ) : ['IN_PROGRESS', 'REVISION_REQUESTED'].includes(order.status) ? (
                    <Button
                      as={Link}
                      to={`/dashboard/service-orders/${order.id}/deliver`}
                      variant="primary"
                      size="sm"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      Deliver Work
                    </Button>
                  ) : null
                }
              />

              {rejectingId === order.id && (
                <form
                  onSubmit={rejectForm.handleSubmit(handleRejectSubmit)}
                  className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4"
                  noValidate
                >
                  <FormField
                    label="Rejection Reason (Optional)"
                    htmlFor={`reject-so-${order.id}`}
                    error={rejectForm.formState.errors.reason?.message}
                  >
                    <Input
                      id={`reject-so-${order.id}`}
                      placeholder="e.g., Unavailable during semester exam week"
                      {...rejectForm.register('reason')}
                    />
                  </FormField>
                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      variant="danger"
                      size="sm"
                      isLoading={rejectMutation.isPending}
                    >
                      Confirm Reject
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRejectingId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      {meta && <ServicePagination meta={meta} onPageChange={setPage} />}
    </div>
  );
}
