import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldAlert, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { resolveMediaUrl } from '../../../utils/formatters.js';
import { SERVICE_CATEGORY_CONFIG } from '../serviceCategories.js';
import { serviceFormSchema } from '../serviceSchemas.js';

export function ServiceForm({
  initialService = null,
  selectedFiles = [],
  existingImages = [],
  onSelectFiles,
  onRemoveSelectedFile,
  onRemoveExistingImage,
  uploadProgress = 0,
  uploadError = '',
  serverError = '',
  isSubmitting = false,
  submitLabel = 'Save Draft & Preview',
  onSubmitForm,
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: {
      title: initialService?.title || '',
      category: initialService?.category || 'PRESENTATION_DESIGN',
      description: initialService?.description || '',
      tagsText: (initialService?.tags || []).join(', '),
      priceRupees: initialService?.pricing?.fixedPricePaise
        ? initialService.pricing.fixedPricePaise / 100
        : 200,
      deliveryDays: initialService?.deliveryDays ?? 2,
      revisionsAllowed: initialService?.revisionsAllowed ?? 2,
      requirementsPrompt: initialService?.requirementsPrompt || '',
      policyAccepted: Boolean(initialService?.policyAccepted),
    },
  });

  useEffect(() => {
    if (initialService) {
      reset({
        title: initialService.title || '',
        category: initialService.category || 'PRESENTATION_DESIGN',
        description: initialService.description || '',
        tagsText: (initialService.tags || []).join(', '),
        priceRupees: initialService.pricing?.fixedPricePaise
          ? initialService.pricing.fixedPricePaise / 100
          : 200,
        deliveryDays: initialService.deliveryDays ?? 2,
        revisionsAllowed: initialService.revisionsAllowed ?? 2,
        requirementsPrompt: initialService.requirementsPrompt || '',
        policyAccepted: Boolean(initialService.policyAccepted),
      });
    }
  }, [initialService, reset]);

  return (
    <form onSubmit={handleSubmit(onSubmitForm)} className="space-y-6" noValidate>
      {serverError && (
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs font-medium text-neutral-700">
          {serverError}
        </div>
      )}

      {/* SECTION A */}
      <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <h3 className="font-display text-base font-bold text-neutral-900">
          Section A — Basic Service Information
        </h3>

        <FormField label="Service Title" htmlFor="svc-title" required error={errors.title?.message}>
          <Input
            id="svc-title"
            placeholder="e.g., Professional PPT Designing for College Seminars"
            error={Boolean(errors.title)}
            {...register('title')}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Category" htmlFor="svc-category" required error={errors.category?.message}>
            <select
              id="svc-category"
              className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800"
              {...register('category')}
            >
              {SERVICE_CATEGORY_CONFIG.map((cat) => (
                <option key={cat.key} value={cat.key}>
                  {cat.label}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            label="Tags (comma-separated, max 10)"
            htmlFor="svc-tags"
            error={errors.tagsText?.message}
          >
            <Input id="svc-tags" placeholder="e.g., ppt, slides, pitch deck" {...register('tagsText')} />
          </FormField>
        </div>

        <FormField
          label="Detailed Description (minimum 30 characters)"
          htmlFor="svc-description"
          required
          error={errors.description?.message}
        >
          <textarea
            id="svc-description"
            rows={5}
            placeholder="Describe what deliverables are included, slide counts/format, and your turnaround workflow..."
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            {...register('description')}
          />
        </FormField>
      </section>

      {/* SECTION B & C */}
      <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <h3 className="font-display text-base font-bold text-neutral-900">
          Section B & C — Fixed Pricing & Delivery Terms
        </h3>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            label="Fixed Price (INR ₹50 – ₹50,000)"
            htmlFor="svc-price"
            required
            error={errors.priceRupees?.message}
          >
            <Input
              id="svc-price"
              type="number"
              min="50"
              max="50000"
              step="1"
              error={Boolean(errors.priceRupees)}
              {...register('priceRupees')}
            />
          </FormField>

          <FormField
            label="Delivery Time (1 – 30 days)"
            htmlFor="svc-delivery-days"
            required
            error={errors.deliveryDays?.message}
          >
            <Input
              id="svc-delivery-days"
              type="number"
              min="1"
              max="30"
              error={Boolean(errors.deliveryDays)}
              {...register('deliveryDays')}
            />
          </FormField>

          <FormField
            label="Revisions Included (0 – 5)"
            htmlFor="svc-revisions"
            required
            error={errors.revisionsAllowed?.message}
          >
            <Input
              id="svc-revisions"
              type="number"
              min="0"
              max="5"
              error={Boolean(errors.revisionsAllowed)}
              {...register('revisionsAllowed')}
            />
          </FormField>
        </div>
      </section>

      {/* SECTION D */}
      <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <h3 className="font-display text-base font-bold text-neutral-900">
          Section D — Showcase Media (Max 5 JPEG/PNG/WebP images, 5 MB each)
        </h3>

        {existingImages.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {existingImages.map((img) => (
              <div key={img.id} className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
                <img src={resolveMediaUrl(img.url)} alt={img.alt} className="h-24 w-full object-cover grayscale" />
                {onRemoveExistingImage && (
                  <button
                    type="button"
                    onClick={() => onRemoveExistingImage(img.id)}
                    className="w-full py-1 text-xs font-semibold text-neutral-600 hover:bg-neutral-50"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div>
          <label
            htmlFor="service-media-input"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 px-4 py-2.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
          >
            <Upload className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Select Showcase Photos
          </label>
          <input
            id="service-media-input"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              if (e.target.files?.length) {
                onSelectFiles(Array.from(e.target.files));
              }
            }}
            className="hidden"
          />
          {selectedFiles.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {selectedFiles.map((file, idx) => (
                <span
                  key={`${file.name}-${idx}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800"
                >
                  {file.name}
                  <button
                    type="button"
                    onClick={() => onRemoveSelectedFile(idx)}
                    className="font-bold text-neutral-600"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          {uploadProgress > 0 && uploadProgress < 100 && (
            <p className="mt-2 text-xs font-medium text-brand-700">Uploading: {uploadProgress}%</p>
          )}
          {uploadError && <p className="mt-2 text-xs font-medium text-neutral-600">{uploadError}</p>}
        </div>
      </section>

      {/* SECTION E */}
      <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <h3 className="font-display text-base font-bold text-neutral-900">
          Section E — Buyer Requirements Prompt
        </h3>
        <FormField
          label="Instructions for Buyer (Optional)"
          htmlFor="svc-requirements-prompt"
          error={errors.requirementsPrompt?.message}
        >
          <textarea
            id="svc-requirements-prompt"
            rows={3}
            placeholder="e.g., Share your presentation topic, rough outline, preferred color palette, and target audience."
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            {...register('requirementsPrompt')}
          />
        </FormField>
      </section>

      {/* SECTION F */}
      <section className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-5">
        <div className="flex items-start gap-2.5 text-neutral-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-neutral-700" aria-hidden="true" />
          <div className="text-xs leading-relaxed">
            <p className="font-bold uppercase tracking-wide">
              Section F — CampusX Academic Integrity & Legitimate Service Policy
            </p>
            <p className="mt-1">
              Exam cheating, completing graded assignments on another student&apos;s behalf,
              plagiarism, impersonation, or selling unauthorized copyrighted content is strictly
              prohibited.
            </p>
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs font-medium text-neutral-800">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-brand-700"
            {...register('policyAccepted')}
          />
          <span>
            I confirm that this service is legitimate, respects academic integrity rules, and uses
            portfolio/showcase assets that I own or have permission to display.
          </span>
        </label>
        {errors.policyAccepted && (
          <p className="text-xs font-medium text-neutral-600">{errors.policyAccepted.message}</p>
        )}
      </section>

      <Button type="submit" variant="primary" size="lg" isLoading={isSubmitting}>
        {submitLabel}
      </Button>
    </form>
  );
}
