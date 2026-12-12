import { zodResolver } from '@hookform/resolvers/zod';
import { RotateCcw } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { revisionRequestFormSchema } from '../serviceOrderSchemas.js';

export function RevisionRequestForm({
  revisionsAllowed,
  revisionCount,
  isSubmitting = false,
  onSubmitRevision,
  onCancel,
}) {
  const remaining = Math.max(0, revisionsAllowed - revisionCount);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(revisionRequestFormSchema),
    defaultValues: { reason: '' },
  });

  async function onValid(values) {
    await onSubmitRevision(values.reason.trim());
    reset();
  }

  return (
    <form
      onSubmit={handleSubmit(onValid)}
      className="space-y-4 rounded-2xl border border-neutral-200 bg-neutral-50/40 p-5"
      noValidate
    >
      <div>
        <h3 className="font-display text-base font-bold text-neutral-900">Request Revision</h3>
        <p className="text-xs text-neutral-600">
          Used {revisionCount} of {revisionsAllowed} allowed revisions ({remaining} remaining).
        </p>
      </div>

      {remaining <= 0 ? (
        <p className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs font-medium text-neutral-700">
          Agreed revision limit ({revisionsAllowed}) has been exhausted. You can approve the
          submitted delivery or contact support if there is an unresolved issue.
        </p>
      ) : (
        <>
          <FormField
            label="What needs to be revised?"
            htmlFor="revision-reason-input"
            required
            error={errors.reason?.message}
          >
            <textarea
              id="revision-reason-input"
              rows={3}
              placeholder="Explain specific slide numbers, section changes, or fixes needed..."
              className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              {...register('reason')}
            />
          </FormField>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Send Revision Request
            </Button>
            {onCancel && (
              <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                Close
              </Button>
            )}
          </div>
        </>
      )}
    </form>
  );
}
