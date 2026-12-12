import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { formatPaiseToINR } from '../../../utils/formatters.js';
import { serviceRequirementsFormSchema } from '../serviceOrderSchemas.js';

const ALLOWED_ACCEPT =
  '.pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp';

export function ServiceRequirementsForm({
  service,
  isSubmitting = false,
  onSubmitOrder,
  onCancel,
}) {
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(serviceRequirementsFormSchema),
    defaultValues: { description: '' },
  });

  function handleFilesChange(e) {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 5) {
      setFileError('You can attach up to 5 reference files.');
      return;
    }
    const oversized = selected.find((f) => f.size > 20 * 1024 * 1024);
    if (oversized) {
      setFileError(`"${oversized.name}" exceeds the 20 MB per-file limit.`);
      return;
    }
    setFileError('');
    setFiles(selected);
  }

  async function onValid(values) {
    await onSubmitOrder({
      description: values.description.trim(),
      referenceFiles: files,
    });
  }

  return (
    <form
      onSubmit={handleSubmit(onValid)}
      className="space-y-4 rounded-2xl border border-brand-200 bg-brand-50/40 p-5"
      noValidate
    >
      <div>
        <h3 className="font-display text-base font-bold text-neutral-900">
          Submit Service Order Request
        </h3>
        <p className="mt-0.5 text-xs text-neutral-600">
          Fixed Price:{' '}
          <strong>
            {formatPaiseToINR(service.pricing?.fixedPricePaise, { compactWholeRupees: true })}
          </strong>{' '}
          • No payment is simulated until the provider accepts your request.
        </p>
      </div>

      {service.requirementsPrompt && (
        <div className="rounded-xl border border-neutral-200 bg-white p-3 text-xs text-neutral-700">
          <strong>Provider Instructions:</strong> {service.requirementsPrompt}
        </div>
      )}

      <FormField
        label="Your Project Requirements"
        htmlFor="order-requirements-description"
        required
        error={errors.description?.message}
      >
        <textarea
          id="order-requirements-description"
          rows={4}
          placeholder="Describe your topic, preferred style, deadline context, and deliverables..."
          className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          {...register('description')}
        />
      </FormField>

      <div>
        <label
          htmlFor="order-reference-files"
          className="block text-xs font-semibold text-neutral-700"
        >
          Optional Reference Files (PDF, DOCX, PPTX, XLSX, PNG/JPG/WebP, max 5 files, 20 MB each)
        </label>
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          <label
            htmlFor="order-reference-files"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            <Upload className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Attach Reference Files ({files.length}/5)
          </label>
          <input
            id="order-reference-files"
            type="file"
            multiple
            accept={ALLOWED_ACCEPT}
            onChange={handleFilesChange}
            className="hidden"
          />
          {files.length > 0 && (
            <span className="text-xs text-neutral-600">{files.map((f) => f.name).join(', ')}</span>
          )}
        </div>
        {fileError && <p className="mt-1 text-xs font-medium text-neutral-600">{fileError}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" isLoading={isSubmitting}>
          Send Order Request
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
