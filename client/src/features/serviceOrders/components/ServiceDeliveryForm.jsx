import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Send, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { deliverWorkFormSchema } from '../serviceOrderSchemas.js';

const ALLOWED_ACCEPT =
  '.pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp';

export function ServiceDeliveryForm({ isSubmitting = false, onSubmitDelivery }) {
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(deliverWorkFormSchema),
    defaultValues: { message: '' },
  });

  function handleFileChange(e) {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 5) {
      setFileError('You can attach up to 5 deliverable files per submission.');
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
    if (files.length === 0) {
      setFileError('Attach at least one deliverable file (PDF, DOCX, PPTX, XLSX, or image).');
      return;
    }
    await onSubmitDelivery({ message: values.message.trim(), files });
    reset();
    setFiles([]);
  }

  return (
    <form
      onSubmit={handleSubmit(onValid)}
      className="space-y-4 rounded-2xl border border-neutral-200 bg-neutral-50/40 p-5"
      noValidate
    >
      <div>
        <h3 className="font-display text-base font-bold text-neutral-900">
          Submit Private Service Deliverables
        </h3>
        <p className="text-xs text-neutral-600">
          Files are stored in CampusX private storage and can only be downloaded by you and the
          buyer.
        </p>
      </div>

      <FormField
        label="Delivery Message"
        htmlFor="delivery-message-input"
        required
        error={errors.message?.message}
      >
        <textarea
          id="delivery-message-input"
          rows={3}
          placeholder="Summarize what you delivered and any notes for review..."
          className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          {...register('message')}
        />
      </FormField>

      <div>
        <label
          htmlFor="delivery-files-input"
          className="block text-xs font-semibold text-neutral-700"
        >
          Deliverable Files (PDF, DOCX, PPTX, XLSX, PNG/JPG/WebP, 1–5 files, max 20 MB each)
        </label>
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          <label
            htmlFor="delivery-files-input"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            <Upload className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Choose Deliverable Files ({files.length}/5)
          </label>
          <input
            id="delivery-files-input"
            type="file"
            multiple
            accept={ALLOWED_ACCEPT}
            onChange={handleFileChange}
            className="hidden"
          />
          {files.length > 0 && (
            <span className="text-xs text-neutral-600">{files.map((f) => f.name).join(', ')}</span>
          )}
        </div>
        {fileError && <p className="mt-1 text-xs font-medium text-neutral-600">{fileError}</p>}
      </div>

      <Button type="submit" variant="primary" isLoading={isSubmitting}>
        <Send className="h-4 w-4" aria-hidden="true" />
        Submit Delivery for Review
      </Button>
    </form>
  );
}
