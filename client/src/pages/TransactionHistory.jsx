import { useState } from 'react';
import { Receipt } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { PaymentStatusBadge } from '../features/payments/components/PaymentStatusBadge.jsx';
import { useMyPaymentsQuery } from '../features/payments/paymentHooks.js';
import { RentalPagination } from '../features/rentals/components/RentalPagination.jsx';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

const TARGET_TABS = [
  { value: 'ALL', label: 'All Types' },
  { value: 'BOOKING', label: 'Rental Bookings' },
  { value: 'SERVICE_ORDER', label: 'Service Orders' },
];

const ROLE_TABS = [
  { value: 'all', label: 'All Activity' },
  { value: 'renter', label: 'Paid (Renter)' },
  { value: 'owner', label: 'Rentals (Owner)' },
  { value: 'buyer', label: 'Paid (Service Buyer)' },
  { value: 'provider', label: 'Services (Provider)' },
];

export function TransactionHistory() {
  const [targetType, setTargetType] = useState('ALL');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  const paymentsQuery = useMyPaymentsQuery({ targetType, role, status, page, limit: 12 });
  const payments = paymentsQuery.data?.data || [];
  const meta = paymentsQuery.data?.meta;

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Transaction &amp; Test Gateway History
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            CampusX Mock Demo &amp; Razorpay Test Mode records — no real money is collected or
            settled.
          </p>
        </div>

        <select
          aria-label="Filter payments by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full rounded-lg border border-outline bg-surface px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-auto"
        >
          <option value="ALL">All Statuses</option>
          <option value="SUCCEEDED">Captured / Succeeded</option>
          <option value="AUTHORIZED">Authorized (Pending Capture)</option>
          <option value="PENDING">Pending Checkout</option>
          <option value="INITIATED">Initiated (Demo)</option>
          <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
          <option value="REFUNDED">Refunded</option>
          <option value="FAILED">Failed</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="EXPIRED">Expired</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {TARGET_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setTargetType(tab.value);
              setPage(1);
            }}
            className={[
              'min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              targetType === tab.value
                ? 'bg-primary text-on-primary shadow-card'
                : 'border border-outline bg-surface text-secondary-text hover:bg-surface-container-low hover:text-on-surface',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {ROLE_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setRole(tab.value);
              setPage(1);
            }}
            className={[
              'min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              role === tab.value
                ? 'bg-secondary text-on-secondary shadow-card'
                : 'border border-outline bg-surface text-secondary-text hover:bg-surface-container-low hover:text-on-surface',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {paymentsQuery.isLoading ? (
        <Spinner fullHeight label="Loading simulated payment records..." />
      ) : paymentsQuery.isError ? (
        <ErrorState
          title="Could Not Load Transactions"
          message={paymentsQuery.error?.message}
          onRetry={() => paymentsQuery.refetch()}
        />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No simulated transactions found"
          description="Accepted rental bookings that enter mock checkout will appear here."
        />
      ) : (
        <div className="space-y-3">
          {payments.map((payment) => {
            const isService = payment.targetType === 'SERVICE_ORDER';
            const title = isService
              ? payment.serviceId?.title ||
                payment.serviceOrderId?.serviceTitleSnapshot ||
                'Campus Micro-Service'
              : payment.itemId?.title || 'Campus Rental Item';
            const targetLink = isService
              ? `/dashboard/service-orders/${payment.serviceOrderId?.id || payment.serviceOrderId}`
              : `/dashboard/bookings/${payment.bookingId?.id || payment.bookingId}`;

            return (
              <div
                key={payment.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-card sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-mono text-xs font-bold text-brand-700">
                      {payment.receiptNumber ||
                        payment.transactionReference ||
                        payment.providerPaymentId ||
                        payment.providerOrderId}
                    </span>
                    <PaymentStatusBadge status={payment.status} />
                    <span className="rounded bg-neutral-100 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                      {isService ? 'Service Order' : 'Rental Booking'}
                    </span>
                    <span
                      className={[
                        'rounded px-2 py-0.5 text-[10px] font-bold uppercase',
                        payment.provider === 'RAZORPAY'
                          ? 'bg-neutral-100 text-neutral-800'
                          : 'bg-neutral-100 text-neutral-800',
                      ].join(' ')}
                    >
                      {payment.provider === 'RAZORPAY' ? 'RAZORPAY TEST' : 'MOCK DEMO'}
                    </span>
                  </div>
                  <p className="font-display text-base font-bold text-neutral-900">{title}</p>
                  <p className="text-xs text-neutral-500">
                    Method: {payment.paymentMethod}
                    {payment.providerOrderId ? ` • Order: ${payment.providerOrderId}` : ''}
                    {payment.providerPaymentId ? ` • Pay: ${payment.providerPaymentId}` : ''} •{' '}
                    {formatISTTimestamp(
                      payment.capturedAt || payment.completedAt || payment.initiatedAt
                    )}
                  </p>
                  {payment.refundedAmountPaise > 0 && (
                    <p className="text-xs font-semibold text-neutral-700">
                      Test Refunded:{' '}
                      {formatPaiseToINR(payment.refundedAmountPaise, { compactWholeRupees: true })}{' '}
                      ({payment.refundStatus})
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <p className="text-lg font-extrabold text-neutral-900">
                    {formatPaiseToINR(payment.totalPayablePaise, { compactWholeRupees: true })}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    {isService
                      ? `Service Fee ${formatPaiseToINR(payment.serviceAmountPaise, { compactWholeRupees: true })}`
                      : `Rent ${formatPaiseToINR(payment.rentalAmountPaise, { compactWholeRupees: true })} + Deposit ${formatPaiseToINR(payment.depositAmountPaise, { compactWholeRupees: true })}`}
                  </p>
                  <Link
                    to={targetLink}
                    className="text-xs font-semibold text-brand-700 hover:underline"
                  >
                    {isService ? 'Open Service Order →' : 'Open Booking →'}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {meta && <RentalPagination meta={meta} onPageChange={setPage} />}
    </div>
  );
}
