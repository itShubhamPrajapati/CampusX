import { AlertTriangle, CreditCard, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import { formatPaiseToINR } from '../../../utils/formatters.js';
import { PaymentStatusBadge } from './PaymentStatusBadge.jsx';

export function RazorpayCheckoutPanel({
  payment,
  amountPaise,
  summaryRows = [],
  modalNotice = '',
  authorizedNotice = '',
  isOpeningModal = false,
  isInitiating = false,
  isVerifying = false,
  isCheckingStatus = false,
  onPayWithRazorpay,
  onRefreshStatus,
}) {
  const isAuthorized = payment?.status === 'AUTHORIZED';

  return (
    <div className="cx-glass space-y-5 rounded-xl p-6 shadow-card">
      <div className="rounded-xl border border-warning/30 bg-warning-container p-4 text-on-warning-container">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-on-warning-container">
              RAZORPAY TEST MODE
            </p>
            <p className="text-sm font-bold">
              RAZORPAY TEST MODE – This is a simulated payment. No real money will be charged.
            </p>
            <p className="text-xs leading-relaxed text-on-warning-container/90">
              Server-verified Razorpay Standard Checkout in test mode. Booking or order confirmation
              happens only after server signature verification and gateway capture.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-outline bg-background p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-on-surface">
            Authoritative Server Payable Breakdown
          </h3>
          {payment?.status && <PaymentStatusBadge status={payment.status} />}
        </div>
        <dl className="mt-3 space-y-2 text-sm tabular-nums">
          {summaryRows.map((row) => (
            <div key={row.label} className="flex items-center justify-between text-on-surface/85">
              <dt className="flex items-center gap-1.5">
                {row.withShield && (
                  <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                )}
                {row.label}
              </dt>
              <dd className="font-semibold text-on-surface">
                {formatPaiseToINR(row.amountPaise, { compactWholeRupees: true })}
              </dd>
            </div>
          ))}
          <div className="flex items-center justify-between border-t border-outline pt-2.5 text-base font-extrabold text-primary">
            <dt>Total Payable (Test Mode)</dt>
            <dd>{formatPaiseToINR(amountPaise, { compactWholeRupees: true })}</dd>
          </div>
        </dl>
      </div>

      {payment?.providerOrderId && (
        <div className="rounded-xl border border-outline bg-background px-4 py-3 text-xs text-secondary-text">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-all">
              Order Ref:{' '}
              <strong className="font-mono text-on-surface">{payment.providerOrderId}</strong>
            </span>
            {payment.providerPaymentId && (
              <span className="min-w-0 break-all">
                Payment Ref:{' '}
                <strong className="font-mono text-on-surface">{payment.providerPaymentId}</strong>
              </span>
            )}
          </div>
        </div>
      )}

      {isVerifying && (
        <div className="rounded-xl border border-info/25 bg-info-container px-4 py-3 text-xs font-semibold text-on-info-container">
          Verifying Razorpay checkout signature and confirming payment capture with CampusX server...
        </div>
      )}

      {(authorizedNotice || isAuthorized) && (
        <div className="rounded-xl border border-warning/30 bg-warning-container px-4 py-3 text-xs font-semibold text-on-warning-container">
          {authorizedNotice ||
            'Payment is AUTHORIZED in Razorpay Test Mode and awaiting capture. Your booking or order is not confirmed yet.'}
        </div>
      )}

      {modalNotice && (
        <div className="rounded-lg border border-outline bg-background px-4 py-3 text-xs text-on-surface">
          {modalNotice}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {!isAuthorized && (
          <Button
            type="button"
            variant="primary"
            size="lg"
            isLoading={isOpeningModal || isInitiating || isVerifying}
            disabled={isVerifying}
            onClick={onPayWithRazorpay}
            className="flex-1"
          >
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            Pay with Razorpay (Test Mode)
          </Button>
        )}

        {payment?.id && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            isLoading={isCheckingStatus}
            disabled={isVerifying}
            onClick={() => onRefreshStatus(payment.id)}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Check Payment Status
          </Button>
        )}
      </div>
    </div>
  );
}
