import { Info, Shield } from 'lucide-react';
import { formatISTTimestamp, formatPaiseToINR } from '../../../utils/formatters.js';
import { DepositStatusBadge } from './DepositStatusBadge.jsx';

export function DepositSummary({ deposit }) {
  if (!deposit) return null;

  return (
    <div className="cx-glass min-w-0 rounded-xl p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <Shield className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-on-surface">
            CampusX Virtual Deposit Ledger
          </h3>
        </div>
        <DepositStatusBadge status={deposit.status} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2.5 text-xs tabular-nums sm:grid-cols-4 sm:gap-3">
        <div className="min-w-0 rounded-lg border border-outline bg-background p-3">
          <dt className="text-secondary-text">Total Held</dt>
          <dd className="mt-1 text-sm font-bold text-on-surface sm:text-base">
            {formatPaiseToINR(deposit.heldAmountPaise, { compactWholeRupees: true })}
          </dd>
        </div>
        <div className="min-w-0 rounded-lg border border-outline bg-background p-3">
          <dt className="text-secondary-text">Refunded</dt>
          <dd className="mt-1 text-sm font-bold text-on-surface sm:text-base">
            {formatPaiseToINR(deposit.refundedAmountPaise, { compactWholeRupees: true })}
          </dd>
        </div>
        <div className="min-w-0 rounded-lg border border-outline-variant bg-secondary-container p-3">
          <dt className="text-on-surface">Forfeited</dt>
          <dd className="mt-1 text-sm font-bold text-primary sm:text-base">
            {formatPaiseToINR(deposit.forfeitedAmountPaise, { compactWholeRupees: true })}
          </dd>
        </div>
        <div className="min-w-0 rounded-lg border border-primary bg-primary p-3 text-on-primary">
          <dt className="text-on-primary/75">Remaining Hold</dt>
          <dd className="mt-1 text-sm font-bold text-on-primary sm:text-base">
            {formatPaiseToINR(deposit.remainingBalancePaise, { compactWholeRupees: true })}
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums text-secondary-text">
        <span>Held At (IST): {formatISTTimestamp(deposit.heldAt)}</span>
        {deposit.releasedAt && <span>Released At (IST): {formatISTTimestamp(deposit.releasedAt)}</span>}
      </div>

      {deposit.resolutionNote && (
        <p className="mt-2.5 break-words rounded-lg border border-outline bg-background px-3 py-2 text-xs text-on-surface">
          <strong>Ledger Note:</strong> {deposit.resolutionNote}
        </p>
      )}

      <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-secondary-text">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Tracked in the internal CampusX Virtual Deposit Ledger for academic demonstration (simulated test-mode environment, not a bank escrow or real-money account).
        </span>
      </p>
    </div>
  );
}
