import { useEffect, useState } from 'react';
import { Eye, Receipt, RotateCcw, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAdminTransactionsQuery } from '../features/admin/adminHooks.js';
import { AdminCollegeSelect } from '../features/admin/components/AdminCollegeSelect.jsx';
import { CsvExportButton } from '../features/admin/components/CsvExportButton.jsx';
import { generateIdempotencyKey } from '../features/bookings/bookingSchemas.js';
import { PaymentStatusBadge } from '../features/payments/components/PaymentStatusBadge.jsx';
import { useCreatePaymentRefundMutation } from '../features/payments/paymentHooks.js';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

const TABS = [
  { key: 'bookings', label: 'Rental Bookings', dataset: 'bookings' },
  { key: 'serviceOrders', label: 'Service Orders', dataset: 'service-orders' },
  { key: 'payments', label: 'Payments & Test Gateway', dataset: 'bookings' },
  { key: 'depositHolds', label: 'Virtual Deposit Holds', dataset: 'disputes' },
];

const STATUS_OPTIONS_BY_TAB = {
  bookings: [
    'REQUESTED',
    'ACCEPTED',
    'PAYMENT_PENDING',
    'CONFIRMED',
    'ACTIVE',
    'RETURN_REQUESTED',
    'DISPUTED',
    'COMPLETED',
    'REJECTED',
    'CANCELLED',
    'EXPIRED',
  ],
  serviceOrders: [
    'REQUESTED',
    'ACCEPTED',
    'PAYMENT_PENDING',
    'IN_PROGRESS',
    'SUBMITTED',
    'REVISION_REQUESTED',
    'COMPLETED',
    'REJECTED',
    'CANCELLED',
    'EXPIRED',
  ],
  payments: ['INITIATED', 'SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED'],
  depositHolds: ['HELD', 'WITHHELD_PENDING_REVIEW', 'REFUNDED', 'PARTIALLY_REFUNDED', 'FORFEITED'],
};

export function AdminTransactions() {
  const [tab, setTab] = useState('bookings');
  const [providerFilter, setProviderFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [page, setPage] = useState(1);
  const [refundTarget, setRefundTarget] = useState(null);
  const [inspectRow, setInspectRow] = useState(null);
  const [refundAmountRupees, setRefundAmountRupees] = useState('');
  const [refundReasonCategory, setRefundReasonCategory] = useState('ADMIN_ADJUSTMENT');
  const [refundReasonNote, setRefundReasonNote] = useState('');

  const refundMutation = useCreatePaymentRefundMutation();

  useEffect(() => {
    if (!refundTarget && !inspectRow) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setRefundTarget(null);
        setInspectRow(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [refundTarget, inspectRow]);

  const txQuery = useAdminTransactionsQuery({
    tab,
    ...(tab === 'payments' ? { provider: providerFilter } : {}),
    search,
    status,
    ...(fromDate ? { fromDate } : {}),
    ...(toDate ? { toDate } : {}),
    ...(collegeId ? { collegeId } : {}),
    page,
    limit: 20,
  });

  const data = txQuery.data?.data;
  const items = data?.items ?? [];
  const pagination = data?.pagination ?? { page: 1, totalPages: 1 };
  const activeTabMeta = TABS.find((t) => t.key === tab) || TABS[0];

  function openRefundModal(payment) {
    const remainingPaise = Math.max(
      0,
      (payment.totalPayablePaise || 0) - (payment.refundedAmountPaise || 0)
    );
    setRefundTarget(payment);
    setRefundAmountRupees(String(Math.floor(remainingPaise / 100)));
    setRefundReasonCategory(
      payment.targetType === 'SERVICE_ORDER' ? 'ADMIN_ADJUSTMENT' : 'DISPUTE_SETTLEMENT'
    );
    setRefundReasonNote('');
  }

  async function submitRefund(e) {
    e.preventDefault();
    if (!refundTarget) return;
    const amountPaise = Math.round(Number(refundAmountRupees) * 100);
    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      toast.error('Enter a valid refund amount of at least ₹1.');
      return;
    }
    try {
      const res = await refundMutation.mutateAsync({
        paymentId: refundTarget.id,
        amountPaise,
        reasonCategory: refundReasonCategory,
        reasonNote: refundReasonNote,
        idempotencyKey: generateIdempotencyKey(),
      });
      toast.success(res.message || 'Razorpay test refund initiated.');
      setRefundTarget(null);
      txQuery.refetch();
    } catch (error) {
      toast.error(error?.message || 'Unable to process Razorpay test refund.');
    }
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-extrabold text-on-surface sm:text-2xl">
            Transaction &amp; Dispute Oversight
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Administrative oversight of bookings, service orders, Mock Demo &amp; Razorpay Test
            Mode payments, refunds, and virtual deposit ledger holds.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <CsvExportButton
            dataset={activeTabMeta.dataset}
            label={`Export ${activeTabMeta.dataset.toUpperCase()} CSV`}
            params={collegeId ? { collegeId } : {}}
          />
          <CsvExportButton
            dataset="disputes"
            label="Disputes CSV"
            params={collegeId ? { collegeId } : {}}
          />
        </div>
      </div>

      <div className="rounded-xl border border-outline bg-background px-4 py-3 text-xs font-medium text-on-surface">
        {data?.disclaimer ||
          'CAMPUSX DEMO PAYMENT SYSTEM — Simulated academic transactions only. Analytics and oversight views are strictly read-only.'}
      </div>

      {/* Tabs & Filters */}
      <div className="min-w-0 space-y-3 rounded-xl border border-outline bg-surface p-4 shadow-card">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setStatus('ALL');
                setSearch('');
                setPage(1);
              }}
              className={[
                'min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                tab === t.key
                  ? 'bg-primary text-on-primary shadow-card'
                  : 'border border-outline bg-background text-secondary-text hover:bg-surface-variant hover:text-on-surface',
              ].join(' ')}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2.5 border-t border-outline pt-3">
          <input
            type="search"
            aria-label="Search reference"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search booking/order/payment ref..."
            className="min-h-[40px] w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-60"
          />
          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-outline bg-surface px-2.5 py-2 text-xs text-on-surface sm:flex-initial"
          />
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-outline bg-surface px-2.5 py-2 text-xs text-on-surface sm:flex-initial"
          />
          <select
            aria-label="Status filter"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface sm:w-auto"
          >
            <option value="ALL">All Statuses</option>
            {(STATUS_OPTIONS_BY_TAB[tab] || []).map((opt) => (
              <option key={opt} value={opt}>
                {opt.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <AdminCollegeSelect
            value={collegeId}
            onChange={(val) => {
              setCollegeId(val);
              setPage(1);
            }}
          />
          {tab === 'payments' && (
            <select
              aria-label="Filter payment provider"
              value={providerFilter}
              onChange={(e) => {
                setProviderFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface sm:w-auto"
            >
              <option value="ALL">All Providers</option>
              <option value="RAZORPAY">Razorpay (Test Mode)</option>
              <option value="MOCK">Mock (Demo Simulation)</option>
            </select>
          )}
          {(search || status !== 'ALL' || fromDate || toDate || collegeId || providerFilter !== 'ALL') && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearch('');
                setStatus('ALL');
                setFromDate('');
                setToDate('');
                setCollegeId('');
                setProviderFilter('ALL');
                setPage(1);
              }}
            >
              Reset Filters
            </Button>
          )}
        </div>
      </div>

      {txQuery.isLoading ? (
        <Spinner fullHeight label="Loading transaction oversight..." />
      ) : txQuery.isError ? (
        <ErrorState
          title="Could Not Load Oversight Records"
          message={txQuery.error?.message}
          onRetry={() => txQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-10 text-center">
          <Receipt className="mx-auto h-9 w-9 text-neutral-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-neutral-700">
            No matching oversight records
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((row) => (
            <div
              key={row.id}
              className="rounded-2xl border border-neutral-200 bg-white p-4 text-xs shadow-sm"
            >
              {tab === 'bookings' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-brand-700">
                        {row.bookingNumber}
                      </span>
                      <Badge variant="info">{row.status}</Badge>
                      {row.dispute && (
                        <Link to={`/admin/disputes/${row.dispute.id}`}>
                          <Badge variant="danger">
                            <ShieldAlert className="mr-1 h-3 w-3" aria-hidden="true" />
                            Dispute: {row.dispute.status}
                          </Badge>
                        </Link>
                      )}
                    </div>
                    <p className="mt-1 font-semibold text-neutral-900">
                      {row.item?.title || 'Rental Item'} ({row.startDate} to {row.endDate})
                    </p>
                    <p className="text-neutral-500">
                      Renter: {row.renter?.fullName || '—'} • Owner: {row.owner?.fullName || '—'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-neutral-900">
                      {formatPaiseToINR(row.priceSnapshot?.estimatedTotalPaise)}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      Simulated Total • {formatISTTimestamp(row.requestedAt)}
                    </p>
                  </div>
                </div>
              )}

              {tab === 'serviceOrders' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-brand-700">{row.orderNumber}</span>
                      <Badge variant="info">{row.status}</Badge>
                    </div>
                    <p className="mt-1 font-semibold text-neutral-900">{row.serviceTitleSnapshot}</p>
                    <p className="text-neutral-500">
                      Buyer: {row.buyer?.fullName || '—'} • Provider:{' '}
                      {row.provider?.fullName || '—'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-neutral-900">
                      {formatPaiseToINR(row.priceSnapshot?.totalPaise)}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      Simulated Service Total • {formatISTTimestamp(row.requestedAt)}
                    </p>
                  </div>
                </div>
              )}

              {tab === 'payments' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-all font-mono font-bold text-brand-700">
                        {row.transactionReference}
                      </span>
                      <PaymentStatusBadge status={row.status} />
                      <Badge variant="neutral">{row.targetType}</Badge>
                      <Badge variant={row.provider === 'RAZORPAY' ? 'info' : 'warning'}>
                        {row.provider === 'RAZORPAY' ? 'RAZORPAY TEST' : 'MOCK DEMO'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-neutral-600">
                      Method: {row.paymentMethod} • Receipt: {row.receiptNumber || '—'}
                      {row.providerOrderId ? ` • Order: ${row.providerOrderId}` : ''}
                      {row.providerPaymentId ? ` • Pay: ${row.providerPaymentId}` : ''}
                    </p>
                    {row.refundedAmountPaise > 0 && (
                      <p className="mt-0.5 font-semibold text-neutral-700">
                        Refunded: {formatPaiseToINR(row.refundedAmountPaise)} ({row.refundStatus})
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5 text-right">
                    <p className="font-bold text-neutral-900">
                      {formatPaiseToINR(row.totalPayablePaise)}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      {formatISTTimestamp(row.capturedAt || row.createdAt)}
                    </p>
                    {row.provider === 'RAZORPAY' &&
                      ['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(row.status) &&
                      (row.totalPayablePaise || 0) - (row.refundedAmountPaise || 0) > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openRefundModal(row)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Issue Test Refund
                        </Button>
                      )}
                  </div>
                </div>
              )}

              {tab === 'depositHolds' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-brand-700">
                        {(typeof row.bookingId === 'object' ? row.bookingId?.bookingNumber : null) ||
                          row.booking?.bookingNumber ||
                          String(row.bookingId || '')}
                      </span>
                      <Badge variant="warning">{row.status}</Badge>
                    </div>
                    <p className="mt-1 text-neutral-600">
                      Renter:{' '}
                      {(typeof row.renterId === 'object' ? row.renterId?.fullName : null) ||
                        row.renter?.fullName ||
                        '—'}{' '}
                      • Owner:{' '}
                      {(typeof row.ownerId === 'object' ? row.ownerId?.fullName : null) ||
                        row.owner?.fullName ||
                        '—'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 text-right">
                    <p className="font-bold text-neutral-900">
                      Held: {formatPaiseToINR(row.heldAmountPaise)}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      Refunded: {formatPaiseToINR(row.refundedAmountPaise)} • Forfeited:{' '}
                      {formatPaiseToINR(row.forfeitedAmountPaise)}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setInspectRow({ tab, row })}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Inspect
                    </Button>
                  </div>
                </div>
              )}

              {tab !== 'depositHolds' && (
                <div className="mt-2 flex justify-end border-t border-neutral-100 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setInspectRow({ tab, row })}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Inspect Record
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className="text-xs text-neutral-600">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {refundTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="refund-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 p-4"
        >
          <form
            onSubmit={submitRefund}
            className="w-full max-w-md space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl"
          >
            <h2 id="refund-modal-title" className="font-display text-lg font-bold text-neutral-900">
              Issue Razorpay Test Mode Refund
            </h2>
            <p className="text-xs text-neutral-600">
              Payment: <span className="font-mono font-semibold">{refundTarget.providerPaymentId}</span>{' '}
              • Max refundable:{' '}
              <strong>
                {formatPaiseToINR(
                  (refundTarget.totalPayablePaise || 0) - (refundTarget.refundedAmountPaise || 0)
                )}
              </strong>
            </p>
            <div>
              <label htmlFor="refund-amount-inr" className="block text-xs font-semibold text-neutral-700">
                Refund Amount (INR)
              </label>
              <input
                id="refund-amount-inr"
                type="number"
                min="1"
                step="1"
                required
                value={refundAmountRupees}
                onChange={(e) => setRefundAmountRupees(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>
            <div>
              <label htmlFor="refund-reason-category" className="block text-xs font-semibold text-neutral-700">
                Reason Category
              </label>
              <select
                id="refund-reason-category"
                value={refundReasonCategory}
                onChange={(e) => setRefundReasonCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900"
              >
                <option value="DISPUTE_SETTLEMENT">Dispute Settlement</option>
                <option value="BOOKING_CANCELLATION">Booking Cancellation</option>
                <option value="SERVICE_ORDER_CANCELLATION">Service Order Cancellation</option>
                <option value="ADMIN_ADJUSTMENT">Admin Adjustment</option>
              </select>
            </div>
            <div>
              <label htmlFor="refund-reason-note" className="block text-xs font-semibold text-neutral-700">
                Audit Note (min 10 chars)
              </label>
              <textarea
                id="refund-reason-note"
                rows={3}
                required
                minLength={10}
                value={refundReasonNote}
                onChange={(e) => setRefundReasonNote(e.target.value)}
                placeholder="Explain why this test refund is being issued..."
                className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setRefundTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" isLoading={refundMutation.isPending}>
                Confirm Test Refund
              </Button>
            </div>
          </form>
        </div>
      )}

      {inspectRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inspect-tx-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="inspect-tx-title" className="font-display text-lg font-bold text-neutral-900">
                  Oversight Record Detail
                </h2>
                <p className="text-xs text-neutral-500">
                  Read-only audit snapshot ({inspectRow.tab})
                </p>
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={() => setInspectRow(null)}>
                Close
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-neutral-900 p-4 text-[11px] text-neutral-100">
              {JSON.stringify(inspectRow.row, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
