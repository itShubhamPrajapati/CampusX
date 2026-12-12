import { BookOpenCheck } from 'lucide-react';
import { formatISTTimestamp, formatPaiseToINR } from '../../../utils/formatters.js';

const EVENT_LABELS = {
  DEPOSIT_NOT_REQUIRED: 'Zero Deposit Booking Confirmed',
  DEPOSIT_HELD: 'Security Deposit Held in Ledger',
  DEPOSIT_DISPUTE_HOLD: 'Frozen for Dispute Review',
  DEPOSIT_FULL_REFUND: 'Full Deposit Refunded to Renter',
  DEPOSIT_PARTIAL_REFUND: 'Partial Deposit Refunded to Renter',
  DEPOSIT_FORFEIT_TO_OWNER: 'Deposit Compensation Forfeited to Owner',
};

export function DepositLedgerTimeline({ entries = [] }) {
  if (!entries || entries.length === 0) {
    return (
      <p className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-500">
        No deposit ledger entries recorded yet for this booking.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {entries.map((entry, idx) => (
        <div
          key={entry.id || idx}
          className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4 text-brand-700" aria-hidden="true" />
              <span className="text-sm font-bold text-neutral-900">
                {EVENT_LABELS[entry.eventType] || entry.eventType}
              </span>
            </div>
            <span className="font-mono text-sm font-bold text-brand-700">
              {formatPaiseToINR(entry.amountPaise, { compactWholeRupees: true })}
            </span>
          </div>

          {entry.note && <p className="mt-1.5 text-xs text-neutral-600">{entry.note}</p>}

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2 text-[11px] text-neutral-500">
            <span>
              Held After: {formatPaiseToINR(entry.heldBalanceAfterPaise, { compactWholeRupees: true })} •
              Refunded: {formatPaiseToINR(entry.refundedTotalAfterPaise, { compactWholeRupees: true })} •
              Forfeited: {formatPaiseToINR(entry.forfeitedTotalAfterPaise, { compactWholeRupees: true })}
            </span>
            <span>{formatISTTimestamp(entry.createdAt)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
