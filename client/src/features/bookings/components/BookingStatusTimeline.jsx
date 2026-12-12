import { Clock } from 'lucide-react';
import { formatISTTimestamp } from '../../../utils/formatters.js';
import { BookingStatusBadge } from './BookingStatusBadge.jsx';

export function BookingStatusTimeline({ history = [] }) {
  if (!history || history.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {history.map((entry, idx) => (
        <div key={entry.id || idx} className="relative flex gap-3.5 pl-1">
          {idx < history.length - 1 && (
            <span
              className="absolute left-[13px] top-7 h-[calc(100%-8px)] w-0.5 bg-neutral-200"
              aria-hidden="true"
            />
          )}
          <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white text-brand-700">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="flex-1 rounded-xl border border-neutral-100 bg-neutral-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {entry.fromStatus && (
                  <span className="text-xs font-medium text-neutral-500">
                    {entry.fromStatus} →
                  </span>
                )}
                <BookingStatusBadge status={entry.toStatus} />
              </div>
              <span className="text-[11px] text-neutral-500">
                {formatISTTimestamp(entry.changedAt)}
              </span>
            </div>
            {entry.reason && <p className="mt-1.5 text-xs text-neutral-700">{entry.reason}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}
