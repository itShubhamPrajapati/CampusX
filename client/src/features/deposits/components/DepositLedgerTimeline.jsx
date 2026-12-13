import { useState } from 'react';
import { BookOpenCheck } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import { formatISTTimestamp, formatPaiseToINR } from '../../../utils/formatters.js';

const EVENT_LABELS = {
  DEPOSIT_NOT_REQUIRED: 'Zero Deposit Booking Confirmed',
  DEPOSIT_HELD: 'Security Deposit Held in Ledger',
  DEPOSIT_DISPUTE_HOLD: 'Frozen for Dispute Review',
  DEPOSIT_FULL_REFUND: 'Full Deposit Refunded to Renter',
  DEPOSIT_PARTIAL_REFUND: 'Partial Deposit Refunded to Renter',
  DEPOSIT_FORFEIT_TO_OWNER: 'Deposit Compensation Forfeited to Owner',
};

const PAGE_SIZE = 5;

export function DepositLedgerTimeline({ entries = [] }) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  if (!entries || entries.length === 0) {
    return (
      <p className="rounded-xl border border-outline bg-background p-4 text-xs text-secondary-text">
        No deposit ledger entries recorded yet for this booking.
      </p>
    );
  }

  const visibleEntries = entries.slice(0, visibleCount);
  const remainingCount = entries.length - visibleEntries.length;

  return (
    <div className="space-y-3">
      {visibleEntries.map((entry, idx) => (
        <div
          key={entry.id || idx}
          className="min-w-0 rounded-xl border border-outline bg-surface p-3.5 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <BookOpenCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate text-sm font-bold text-on-surface">
                {EVENT_LABELS[entry.eventType] || entry.eventType}
              </span>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-primary">
              {formatPaiseToINR(entry.amountPaise, { compactWholeRupees: true })}
            </span>
          </div>

          {entry.note && (
            <p className="mt-1.5 break-words text-xs leading-relaxed text-secondary-text">
              {entry.note}
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-outline pt-2 text-[11px] tabular-nums text-secondary-text">
            <span className="break-words">
              Held: {formatPaiseToINR(entry.heldBalanceAfterPaise, { compactWholeRupees: true })} •{' '}
              Refunded: {formatPaiseToINR(entry.refundedTotalAfterPaise, { compactWholeRupees: true })}{' '}
              • Forfeited:{' '}
              {formatPaiseToINR(entry.forfeitedTotalAfterPaise, { compactWholeRupees: true })}
            </span>
            <span>{formatISTTimestamp(entry.createdAt)}</span>
          </div>
        </div>
      ))}

      {remainingCount > 0 && (
        <div className="pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
          >
            Show {Math.min(PAGE_SIZE, remainingCount)} More Ledger{' '}
            {Math.min(PAGE_SIZE, remainingCount) === 1 ? 'Entry' : 'Entries'} ({remainingCount}{' '}
            remaining)
          </Button>
        </div>
      )}
    </div>
  );
}
