import { Receipt } from 'lucide-react';
import { formatISTTimestamp, formatPaiseToINR } from '../../../utils/formatters.js';
import { PaymentStatusBadge } from './PaymentStatusBadge.jsx';

export function PaymentReceipt({ payment }) {
  if (!payment) return null;

  const isRazorpay = payment.provider === 'RAZORPAY';
  const isServiceOrder = payment.targetType === 'SERVICE_ORDER';

  return (
    <div className="cx-glass rounded-xl p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline pb-3">
        <div className="flex items-center gap-2">
          <Receipt className="h-5 w-5 text-primary" aria-hidden="true" />
          <div>
            <h3 className="font-display text-sm font-bold text-on-surface">
              {isRazorpay ? 'Razorpay Test Mode Receipt' : 'Demo Payment Receipt'}
            </h3>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-secondary-text">
              {isRazorpay
                ? 'RAZORPAY TEST MODE • Simulated Gateway — No Real Money Charged'
                : 'CampusX Demo Simulation • No Real Money Charged'}
            </p>
          </div>
        </div>
        <PaymentStatusBadge status={payment.status} />
      </div>

      <dl className="mt-4 grid gap-3 text-xs tabular-nums sm:grid-cols-2">
        <div>
          <dt className="text-secondary-text">Receipt / Ref</dt>
          <dd className="mt-0.5 font-mono font-semibold text-on-surface">
            {payment.receiptNumber || payment.transactionReference || payment.providerPaymentId}
          </dd>
        </div>
        <div>
          <dt className="text-secondary-text">Provider & Method</dt>
          <dd className="mt-0.5 font-semibold text-on-surface">
            {isRazorpay ? 'RAZORPAY TEST' : 'MOCK DEMO'} ({payment.paymentMethod})
          </dd>
        </div>

        {isRazorpay && payment.providerOrderId && (
          <div>
            <dt className="text-secondary-text">Razorpay Order ID</dt>
            <dd className="mt-0.5 font-mono text-on-surface">{payment.providerOrderId}</dd>
          </div>
        )}
        {isRazorpay && payment.providerPaymentId && (
          <div>
            <dt className="text-secondary-text">Razorpay Payment ID</dt>
            <dd className="mt-0.5 font-mono text-on-surface">{payment.providerPaymentId}</dd>
          </div>
        )}

        {isServiceOrder ? (
          <div>
            <dt className="text-secondary-text">Service Fee</dt>
            <dd className="mt-0.5 font-semibold text-on-surface">
              {formatPaiseToINR(payment.serviceAmountPaise, { compactWholeRupees: true })}
            </dd>
          </div>
        ) : (
          <>
            <div>
              <dt className="text-secondary-text">Rental Amount</dt>
              <dd className="mt-0.5 font-semibold text-on-surface">
                {formatPaiseToINR(payment.rentalAmountPaise, { compactWholeRupees: true })}
              </dd>
            </div>
            <div>
              <dt className="text-secondary-text">Security Deposit Held</dt>
              <dd className="mt-0.5 font-semibold text-on-surface">
                {formatPaiseToINR(payment.depositAmountPaise, { compactWholeRupees: true })}
              </dd>
            </div>
          </>
        )}

        <div>
          <dt className="text-secondary-text">
            {isRazorpay ? 'Total (Test Mode)' : 'Total Simulated'}
          </dt>
          <dd className="mt-0.5 font-bold text-primary">
            {formatPaiseToINR(payment.totalPayablePaise, { compactWholeRupees: true })}
          </dd>
        </div>

        {payment.refundedAmountPaise > 0 && (
          <div>
            <dt className="text-secondary-text">Test Refunded</dt>
            <dd className="mt-0.5 font-semibold text-on-surface">
              {formatPaiseToINR(payment.refundedAmountPaise, { compactWholeRupees: true })} (
              {payment.refundStatus})
            </dd>
          </div>
        )}

        <div>
          <dt className="text-neutral-500">Timestamp (IST)</dt>
          <dd className="mt-0.5 text-neutral-700">
            {formatISTTimestamp(
              payment.capturedAt || payment.completedAt || payment.failedAt || payment.initiatedAt
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}
