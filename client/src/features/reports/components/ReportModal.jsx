import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../../../components/ui/Button.jsx';
import { useSubmitReportMutation } from '../reportHooks.js';

const REASON_OPTIONS = [
  { value: 'HARASSMENT', label: 'Harassment or hostile conduct' },
  { value: 'SCAM_ATTEMPT', label: 'Fraud / scam attempt' },
  { value: 'OFF_PLATFORM_SOLICITATION', label: 'Off-platform payment solicitation' },
  { value: 'SPAM', label: 'Spam or repeated nuisance' },
  { value: 'INAPPROPRIATE_CONTENT', label: 'Inappropriate content' },
  { value: 'ABUSIVE_REVIEW', label: 'Abusive or retaliatory review' },
  { value: 'OTHER', label: 'Other policy concern' },
];

export function ReportModal({ isOpen, onClose, targetType, targetId, targetLabel = '' }) {
  const [reason, setReason] = useState(
    targetType === 'REVIEW' ? 'ABUSIVE_REVIEW' : 'INAPPROPRIATE_CONTENT'
  );
  const [description, setDescription] = useState('');
  const submitMutation = useSubmitReportMutation();

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    const clean = description.trim();
    if (clean.length < 10) {
      toast.error('Please enter at least 10 characters explaining the issue.');
      return;
    }

    try {
      await submitMutation.mutateAsync({
        targetType,
        targetId,
        reason,
        description: clean,
      });
      toast.success('Report submitted to campus moderators.');
      setDescription('');
      onClose();
    } catch (error) {
      toast.error(error?.message || 'Unable to submit report.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-secondary/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="cx-glass w-full max-w-md rounded-2xl p-6 shadow-modal">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-50 text-neutral-600">
              <Flag className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="report-modal-title" className="text-base font-bold text-neutral-900">
                Report {targetType.toLowerCase()}
              </h2>
              {targetLabel && <p className="text-xs text-neutral-500">{targetLabel}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-xs font-semibold text-neutral-700">
              Reason
            </label>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {REASON_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="report-description"
              className="block text-xs font-semibold text-neutral-700"
            >
              Details (min 10 characters)
            </label>
            <textarea
              id="report-description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe clearly what happened so campus moderators can review it..."
              maxLength={1000}
              required
              className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            <p className="mt-1 text-right text-[11px] text-neutral-400">
              {description.length}/1000
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              isLoading={submitMutation.isPending}
            >
              Submit Report
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
