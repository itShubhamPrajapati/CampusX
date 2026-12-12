import { CheckCircle2, MessageSquare } from 'lucide-react';
import { formatISTTimestamp, formatPaiseToINR } from '../../../utils/formatters.js';
import { DisputeEvidence } from './DisputeEvidence.jsx';

export function DisputeTimeline({ dispute }) {
  if (!dispute) return null;

  return (
    <div className="space-y-4">
      {/* Initial Complaint */}
      <div className="rounded-2xl border border-neutral-200 bg-neutral-50/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-bold text-neutral-800">
              Opened by {dispute.raisedByRole}
            </span>
            <span className="text-xs font-semibold text-neutral-700">
              {dispute.reasonCategory.replace(/_/g, ' ')}
            </span>
          </div>
          <span className="text-xs text-neutral-500">{formatISTTimestamp(dispute.createdAt)}</span>
        </div>

        <h4 className="mt-2 font-display text-base font-bold text-neutral-900">{dispute.title}</h4>
        <p className="mt-1 whitespace-pre-line text-sm text-neutral-700">{dispute.description}</p>

        {dispute.requestedDeductionPaise > 0 && (
          <p className="mt-2 text-xs font-semibold text-neutral-800">
            Requested Deposit Deduction:{' '}
            {formatPaiseToINR(dispute.requestedDeductionPaise, { compactWholeRupees: true })}
          </p>
        )}

        {dispute.evidence?.length > 0 && (
          <div className="mt-4">
            <DisputeEvidence disputeId={dispute.id} evidence={dispute.evidence} />
          </div>
        )}
      </div>

      {/* Responses */}
      {(dispute.responses || []).map((resp) => (
        <div
          key={resp.id}
          className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-800">
              <MessageSquare className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Response from {resp.responderRole}
            </div>
            <span className="text-xs text-neutral-500">{formatISTTimestamp(resp.createdAt)}</span>
          </div>
          <p className="mt-2 whitespace-pre-line text-sm text-neutral-700">{resp.message}</p>

          {resp.evidence?.length > 0 && (
            <div className="mt-4">
              <DisputeEvidence disputeId={dispute.id} evidence={resp.evidence} />
            </div>
          )}
        </div>
      ))}

      {/* Final Resolution */}
      {dispute.status === 'RESOLVED' && (
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50/50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-neutral-900">
              <CheckCircle2 className="h-5 w-5 text-neutral-700" aria-hidden="true" />
              Admin Resolution: {dispute.resolution?.replace(/_/g, ' ')}
            </div>
            <span className="text-xs text-neutral-800">
              {formatISTTimestamp(dispute.resolvedAt)}
            </span>
          </div>

          <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-neutral-800">Refunded to Renter</dt>
              <dd className="text-base font-bold text-neutral-900">
                {formatPaiseToINR(dispute.refundAmountPaise, { compactWholeRupees: true })}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-800">Forfeited to Owner</dt>
              <dd className="text-base font-bold text-neutral-900">
                {formatPaiseToINR(dispute.forfeitedAmountPaise, { compactWholeRupees: true })}
              </dd>
            </div>
          </dl>

          {dispute.resolutionNote && (
            <p className="mt-3 text-sm text-neutral-950">
              <strong>Admin Note:</strong> {dispute.resolutionNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
