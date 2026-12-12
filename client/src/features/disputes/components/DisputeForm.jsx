import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { DISPUTE_CATEGORY_OPTIONS, openDisputeFormSchema } from '../disputeSchemas.js';

export function DisputeForm({
  maxDepositPaise = 0,
  isSubmitting = false,
  onSubmitDispute,
  onCancel,
}) {
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(openDisputeFormSchema),
    defaultValues: {
      reasonCategory: 'DAMAGE_TO_ITEM',
      title: '',
      description: '',
      requestedDeductionRupees: 0,
    },
  });

  function handleFileChange(e) {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 3) {
      setFileError('You can attach up to 3 evidence images.');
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

  async function onFormValid(values) {
    const requestedDeductionPaise = Math.round(Number(values.requestedDeductionRupees || 0) * 100);
    if (requestedDeductionPaise > maxDepositPaise) {
      setFileError(
        `Requested deduction cannot exceed held deposit (₹${(maxDepositPaise / 100).toFixed(0)}).`
      );
      return;
    }
    await onSubmitDispute({
      reasonCategory: values.reasonCategory,
      title: values.title,
      description: values.description,
      requestedDeductionPaise,
      files,
    });
  }

  return (
    <form
      onSubmit={handleSubmit(onFormValid)}
      className="space-y-4 rounded-2xl border border-neutral-200 bg-neutral-50/40 p-5"
      noValidate
    >
      <div className="flex items-start gap-2.5 text-neutral-900">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-neutral-700" aria-hidden="true" />
        <div>
          <h3 className="font-display text-base font-bold">Open Rental Dispute</h3>
          <p className="text-xs text-neutral-800">
            Opening a dispute freezes automatic deposit release until a campus admin reviews
            evidence from both students.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Dispute Category"
          htmlFor="dispute-category"
          required
          error={errors.reasonCategory?.message}
        >
          <select
            id="dispute-category"
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800"
            {...register('reasonCategory')}
          >
            {DISPUTE_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          label={`Requested Deposit Deduction (INR, max ₹${Math.floor(maxDepositPaise / 100)})`}
          htmlFor="dispute-deduction"
          error={errors.requestedDeductionRupees?.message}
        >
          <Input
            id="dispute-deduction"
            type="number"
            min="0"
            max={Math.floor(maxDepositPaise / 100)}
            step="1"
            {...register('requestedDeductionRupees')}
          />
        </FormField>
      </div>

      <FormField label="Short Title" htmlFor="dispute-title" required error={errors.title?.message}>
        <Input
          id="dispute-title"
          placeholder="e.g., Tripod leg latch cracked upon return"
          error={Boolean(errors.title)}
          {...register('title')}
        />
      </FormField>

      <FormField
        label="Detailed Explanation"
        htmlFor="dispute-description"
        required
        error={errors.description?.message}
      >
        <textarea
          id="dispute-description"
          rows={4}
          placeholder="Explain clearly what happened during pickup, use, or return..."
          className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          {...register('description')}
        />
      </FormField>

      <div>
        <label
          htmlFor="dispute-evidence-files"
          className="block text-xs font-semibold text-neutral-700"
        >
          Private Evidence Photos (up to 3 images; visible only to involved parties & admin)
        </label>
        <div className="mt-1.5 flex items-center gap-3">
          <label
            htmlFor="dispute-evidence-files"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            <Upload className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Choose Photos ({files.length}/3)
          </label>
          <input
            id="dispute-evidence-files"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          {files.length > 0 && (
            <span className="text-xs text-neutral-600">
              {files.map((f) => f.name).join(', ')}
            </span>
          )}
        </div>
        {fileError && <p className="mt-1 text-xs font-medium text-neutral-600">{fileError}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" size="sm" isLoading={isSubmitting}>
          Submit Dispute & Freeze Deposit
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
