import { useState } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, ShieldCheck, XCircle } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import { formatPaiseToINR } from '../../../utils/formatters.js';

const METHOD_OPTIONS = [
  { value: 'MOCK_UPI', label: 'Demo UPI (Simulated)' },
  { value: 'MOCK_CARD', label: 'Demo Campus Card (Simulated)' },
  { value: 'MOCK_NETBANKING', label: 'Demo NetBanking (Simulated)' },
  { value: 'MOCK_WALLET', label: 'Demo Campus Wallet (Simulated)' },
];

export function MockCheckout({
  booking,
  activePayment,
  isInitiating,
  isCompleting,
  onInitiate,
  onComplete,
}) {
  const [selectedMethod, setSelectedMethod] = useState(
    activePayment?.paymentMethod || 'MOCK_UPI'
  );
  const rentalPaise = booking.priceSnapshot?.rentalTotalPaise ?? 0;
  const depositPaise = booking.priceSnapshot?.depositPaise ?? 0;
  const totalPaise = booking.priceSnapshot?.estimatedTotalPaise ?? 0;

  return (
    <div className="cx-glass space-y-5 rounded-xl p-6 shadow-card">
      {/* Mandatory Non-Real-Money Demo Disclaimer Banner */}
      <div className="rounded-xl border border-warning/30 bg-warning-container p-4 text-on-warning-container">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-on-warning-container">
              CAMPUSX DEMO PAYMENT SYSTEM
            </p>
            <p className="text-sm font-bold">
              DEMO SIMULATION – NO REAL MONEY WILL BE CHARGED
            </p>
            <p className="text-xs leading-relaxed text-on-warning-container/90">
              This checkout simulates reservation confirmation and records a virtual refundable
              security deposit hold in the CampusX ledger for live project demonstration.
            </p>
          </div>
        </div>
      </div>

      {/* Authoritative Server Pricing Summary */}
      <div className="rounded-xl border border-outline bg-background p-4">
        <h3 className="font-display text-sm font-bold text-on-surface">
          Authoritative Booking Amount Breakdown
        </h3>
        <dl className="mt-3 space-y-2 text-sm tabular-nums">
          <div className="flex items-center justify-between text-on-surface/85">
            <dt>
              Rental Subtotal ({booking.rentalDays} {booking.rentalDays === 1 ? 'day' : 'days'})
            </dt>
            <dd className="font-semibold text-on-surface">
              {formatPaiseToINR(rentalPaise, { compactWholeRupees: true })}
            </dd>
          </div>
          <div className="flex items-center justify-between text-on-surface/85">
            <dt className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Refundable Security Deposit (Virtual Ledger Hold)
            </dt>
            <dd className="font-semibold text-on-surface">
              {formatPaiseToINR(depositPaise, { compactWholeRupees: true })}
            </dd>
          </div>
          <div className="flex items-center justify-between border-t border-outline pt-2.5 text-base font-extrabold text-primary">
            <dt>Total Simulated Checkout</dt>
            <dd>{formatPaiseToINR(totalPaise, { compactWholeRupees: true })}</dd>
          </div>
        </dl>
      </div>

      {/* Method selection & checkout initiation */}
      {!activePayment || activePayment.status !== 'INITIATED' ? (
        <div className="space-y-4">
          <div>
            <label
              htmlFor="mock-payment-method"
              className="block text-xs font-semibold uppercase tracking-wide text-secondary-text"
            >
              Simulated Payment Method
            </label>
            <select
              id="mock-payment-method"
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
            isLoading={isInitiating}
            onClick={() => onInitiate(selectedMethod)}
            className="w-full"
          >
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            Start Demo Checkout ({formatPaiseToINR(totalPaise, { compactWholeRupees: true })})
          </Button>
        </div>
      ) : (
        <div className="space-y-4 rounded-xl border border-outline-variant bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-on-surface">
                Active Demo Checkout Session
              </p>
              <p className="mt-0.5 font-mono text-xs text-secondary-text">
                {activePayment.providerPaymentId} • {activePayment.paymentMethod}
              </p>
            </div>
            <span className="rounded-full border border-outline bg-surface px-2.5 py-0.5 text-xs font-semibold text-on-surface">
              Awaiting Simulated Result
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Button
              type="button"
              variant="primary"
              isLoading={isCompleting}
              onClick={() => onComplete(activePayment.id, 'SUCCEEDED')}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Simulate Successful Payment
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isCompleting}
              onClick={() => onComplete(activePayment.id, 'FAILED')}
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Simulate Failed Payment
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
