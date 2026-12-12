import { Shield } from 'lucide-react';
import { formatISTTimestamp, formatPaiseToINR } from '../../../utils/formatters.js';
import { DepositStatusBadge } from './DepositStatusBadge.jsx';

export function DepositSummary({ deposit }) {
  if (!deposit) return null;

  return (
    <div className="cx-glass rounded-xl p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline pb-3">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-on-surface">
            Virtual Security Deposit Hold
          </h3>
        </div>
        <DepositStatusBadge status={deposit.status} />
      </div>

      <dl className="mt-4 grid gap-3 text-xs tabular-nums sm:grid-cols-4">
        <div className="rounded-lg border border-outline bg-background p-3">
          <dt className="text-secondary-text">Total Held</dt>
          <dd className="mt-1 text-base font-bold text-on-surface">
            {formatPaiseToINR(deposit.heldAmountPaise, { compactWholeRupees: true })}
          </dd>
        </div>
        <div className="rounded-lg border border-outline bg-background p-3">
          <dt className="text-secondary-text">Refunded</dt>
          <dd className="mt-1 text-base font-bold text-on-surface">
            {formatPaiseToINR(deposit.refundedAmountPaise, { compactWholeRupees: true })}
          </dd>
        </div>
        <div className="rounded-lg border border-outline-variant bg-secondary-container p-3">
          <dt className="text-on-surface">Forfeited</dt>
          <dd className="mt-1 text-base font-bold text-primary">
            {formatPaiseToINR(deposit.forfeitedAmountPaise, { compactWholeRupees: true })}
          </dd>
        </div>
        <div className="rounded-lg border border-primary bg-primary p-3 text-on-primary">
          <dt className="text-on-primary/75">Locked Balance</dt>
          <dd className="mt-1 text-base font-bold text-on-primary">
            {formatPaiseToINR(deposit.remainingBalancePaise, { compactWholeRupees: true })}
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-secondary-text">
        <span>Held At (IST): {formatISTTimestamp(deposit.heldAt)}</span>
        {deposit.releasedAt && <span>Released At (IST): {formatISTTimestamp(deposit.releasedAt)}</span>}
      </div>

      {deposit.resolutionNote && (
        <p className="mt-2 rounded-lg border border-outline bg-background px-3 py-2 text-xs text-on-surface">
          <strong>Ledger Note:</strong> {deposit.resolutionNote}
        </p>
      )}
    </div>
  );
}
