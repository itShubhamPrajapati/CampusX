import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Gavel, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { formatPaiseToINR } from '../../../utils/formatters.js';
import { resolveDisputeFormSchema } from '../disputeSchemas.js';

export function DisputeResolution({
  dispute,
  depositHold,
  isMarkingReview = false,
  isResolving = false,
  onMarkUnderReview,
  onResolve,
}) {
  const heldPaise = depositHold?.heldAmountPaise ?? 0;
  const maxRupees = Math.floor(heldPaise / 100);

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(resolveDisputeFormSchema),
    defaultValues: {
      resolution: 'FULL_REFUND',
      refundAmountRupees: maxRupees,
      resolutionNote: '',
    },
  });

  const resolutionType = watch('resolution');
  const refundRupees = Number(watch('refundAmountRupees') || 0);

  useEffect(() => {
    if (resolutionType === 'FULL_REFUND') {
      setValue('refundAmountRupees', heldPaise / 100);
    } else if (resolutionType === 'NO_REFUND') {
      setValue('refundAmountRupees', 0);
    }
  }, [resolutionType, heldPaise, setValue]);

  let computedRefundPaise = heldPaise;
  let computedForfeitPaise = 0;
  let splitInvalid = false;

  if (resolutionType === 'FULL_REFUND') {
    computedRefundPaise = heldPaise;
    computedForfeitPaise = 0;
  } else if (resolutionType === 'NO_REFUND') {
    computedRefundPaise = 0;
    computedForfeitPaise = heldPaise;
  } else if (resolutionType === 'PARTIAL_REFUND') {
    computedRefundPaise = Math.round(refundRupees * 100);
    computedForfeitPaise = heldPaise - computedRefundPaise;
    splitInvalid =
      heldPaise === 0 ||
      !Number.isSafeInteger(computedRefundPaise) ||
      computedRefundPaise <= 0 ||
      computedForfeitPaise <= 0;
  }

  async function onSubmit(values) {
    if (splitInvalid) return;
    await onResolve({
      resolution: values.resolution,
      refundAmountPaise: computedRefundPaise,
      forfeitedAmountPaise: computedForfeitPaise,
      resolutionNote: values.resolutionNote,
    });
  }

  if (!['OPEN', 'UNDER_REVIEW'].includes(dispute.status)) {
    return null;
  }

  return (
    <div className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-4">
        <div className="flex items-center gap-2">
          <Gavel className="h-5 w-5 text-brand-700" aria-hidden="true" />
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-900">
              Admin Deposit Settlement
            </h3>
            <p className="text-xs text-neutral-600">
              Atomic settlement releases or allocates the virtual deposit hold and closes the booking.
            </p>
          </div>
        </div>

        {dispute.status === 'OPEN' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isMarkingReview}
            onClick={onMarkUnderReview}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Mark Under Review
          </Button>
        )}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Resolution Outcome"
            htmlFor="admin-dispute-resolution"
            required
            error={errors.resolution?.message}
          >
            <select
              id="admin-dispute-resolution"
              className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800"
              {...register('resolution')}
            >
              <option value="FULL_REFUND">Full Refund to Renter</option>
              {heldPaise > 0 && <option value="PARTIAL_REFUND">Partial Refund Split</option>}
              {heldPaise > 0 && <option value="NO_REFUND">No Refund (Forfeit to Owner)</option>}
            </select>
          </FormField>

          {resolutionType === 'PARTIAL_REFUND' && (
            <FormField
              label={`Renter Refund Amount (INR, 1 to ${Math.max(1, maxRupees - 1)})`}
              htmlFor="admin-partial-refund-rupees"
              error={
                splitInvalid
                  ? 'Both renter refund and owner compensation must be positive and sum to held deposit.'
                  : undefined
              }
            >
              <Input
                id="admin-partial-refund-rupees"
                type="number"
                min="1"
                max={Math.max(1, maxRupees - 1)}
                step="1"
                {...register('refundAmountRupees')}
              />
            </FormField>
          )}
        </div>

        <div className="grid gap-3 rounded-xl bg-neutral-50 p-4 text-xs sm:grid-cols-3">
          <div>
            <p className="text-neutral-500">Held Deposit</p>
            <p className="mt-0.5 text-sm font-bold text-neutral-900">
              {formatPaiseToINR(heldPaise, { compactWholeRupees: true })}
            </p>
          </div>
          <div>
            <p className="text-neutral-700">To Renter (Refund)</p>
            <p className="mt-0.5 text-sm font-bold text-neutral-800">
              {formatPaiseToINR(Math.max(0, computedRefundPaise), { compactWholeRupees: true })}
            </p>
          </div>
          <div>
            <p className="text-neutral-700">To Owner (Compensation)</p>
            <p className="mt-0.5 text-sm font-bold text-neutral-800">
              {formatPaiseToINR(Math.max(0, computedForfeitPaise), { compactWholeRupees: true })}
            </p>
          </div>
        </div>

        <FormField
          label="Admin Resolution Note"
          htmlFor="admin-resolution-note"
          required
          error={errors.resolutionNote?.message}
        >
          <textarea
            id="admin-resolution-note"
            rows={3}
            placeholder="Record the final findings and deposit decision for both students..."
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            {...register('resolutionNote')}
          />
        </FormField>

        <Button
          type="submit"
          variant="primary"
          disabled={splitInvalid}
          isLoading={isResolving}
        >
          Confirm & Resolve Dispute
        </Button>
      </form>
    </div>
  );
}
