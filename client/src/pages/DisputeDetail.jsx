import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Send, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { DepositLedgerTimeline } from '../features/deposits/components/DepositLedgerTimeline.jsx';
import { DepositSummary } from '../features/deposits/components/DepositSummary.jsx';
import { useDepositLedgerQuery } from '../features/deposits/depositHooks.js';
import { DisputeStatusBadge } from '../features/disputes/components/DisputeStatusBadge.jsx';
import { DisputeTimeline } from '../features/disputes/components/DisputeTimeline.jsx';
import {
  useDisputeDetailsQuery,
  useRespondDisputeMutation,
} from '../features/disputes/disputeHooks.js';
import { respondDisputeFormSchema } from '../features/disputes/disputeSchemas.js';

export function DisputeDetail() {
  const { id } = useParams();
  const detailQuery = useDisputeDetailsQuery(id);
  const respondMutation = useRespondDisputeMutation();

  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState('');

  const dispute = detailQuery.data?.data?.dispute;
  const depositHold = detailQuery.data?.data?.depositHold;
  const bookingId = dispute?.bookingId?.id || dispute?.bookingId;

  const ledgerQuery = useDepositLedgerQuery(bookingId, { enabled: Boolean(bookingId) });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(respondDisputeFormSchema),
    defaultValues: { message: '' },
  });

  if (detailQuery.isLoading) {
    return <Spinner fullHeight label="Loading dispute thread..." />;
  }

  if (detailQuery.isError) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState
          title="Could Not Load Dispute"
          message={detailQuery.error?.message}
          onRetry={() => detailQuery.refetch()}
        />
      </div>
    );
  }

  function handleFileChange(e) {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 3) {
      setFileError('You can attach at most 3 images per response.');
      return;
    }
    const invalid = selected.find(
      (f) => !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024
    );
    if (invalid) {
      setFileError('Only JPEG, PNG, or WebP images under 5 MB each are allowed.');
      return;
    }
    setFileError('');
    setFiles(selected);
  }

  async function onSubmitResponse(values) {
    try {
      await respondMutation.mutateAsync({
        disputeId: dispute.id,
        message: values.message,
        files,
      });
      toast.success('Response submitted to dispute thread.');
      reset();
      setFiles([]);
    } catch (error) {
      toast.error(error?.message || 'Unable to submit response.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to="/dashboard/disputes" variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Disputes
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {bookingId && (
            <Button as={Link} to={`/dashboard/bookings/${bookingId}`} variant="outline" size="sm">
              View Booking
            </Button>
          )}
          <DisputeStatusBadge status={dispute.status} />
        </div>
      </div>

      <div className="cx-surface p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
          Rental Dispute • {dispute.reasonCategory?.replace(/_/g, ' ')}
        </p>
        <h1 className="mt-1 font-display text-xl font-bold text-on-surface sm:text-2xl">
          {dispute.title}
        </h1>
      </div>

      {depositHold && <DepositSummary deposit={depositHold} />}

      <DisputeTimeline dispute={dispute} />

      {['OPEN', 'UNDER_REVIEW'].includes(dispute.status) && (
        <form
          onSubmit={handleSubmit(onSubmitResponse)}
          className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card"
          noValidate
        >
          <h3 className="font-display text-base font-bold text-neutral-900">
            Add Counter-Evidence or Explanation
          </h3>

          <FormField
            label="Message"
            htmlFor="dispute-response-message"
            required
            error={errors.message?.message}
          >
            <textarea
              id="dispute-response-message"
              rows={3}
              placeholder="Provide your account of the item condition, pickup, or return..."
              className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              {...register('message')}
            />
          </FormField>

          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="dispute-response-files"
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
            >
              <Upload className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Attach Photos ({files.length}/3)
            </label>
            <input
              id="dispute-response-files"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            {files.length > 0 && (
              <span className="text-xs text-neutral-600">{files.map((f) => f.name).join(', ')}</span>
            )}
          </div>
          {fileError && <p className="text-xs font-medium text-neutral-600">{fileError}</p>}

          <Button type="submit" variant="primary" size="sm" isLoading={respondMutation.isPending}>
            <Send className="h-4 w-4" aria-hidden="true" />
            Post Response
          </Button>
        </form>
      )}

      {(ledgerQuery.data?.data?.entries || []).length > 0 && (
        <div className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
          <h3 className="font-display text-lg font-bold text-neutral-900">
            Security Deposit Ledger Timeline
          </h3>
          <DepositLedgerTimeline entries={ledgerQuery.data.data.entries} />
        </div>
      )}
    </div>
  );
}
