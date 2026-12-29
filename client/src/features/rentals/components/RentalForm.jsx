import { useEffect, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ImagePlus, MapPin, Trash2, UploadCloud } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { resolveMediaUrl } from '../../../utils/formatters.js';
import {
  RENTAL_CATEGORY_OPTIONS,
  RENTAL_CONDITION_OPTIONS,
  rentalFormSchema,
} from '../rentalSchemas.js';

const DEFAULT_VALUES = {
  title: '',
  category: 'ACADEMIC',
  brand: '',
  description: '',
  condition: 'GOOD',
  perDayRupees: '',
  perWeekRupees: '',
  depositRupees: '',
  minRentalDays: 1,
  maxRentalDays: 14,
  pickupLocation: '',
  pickupInstructions: '',
};

export function RentalForm({
  initialValues = null,
  existingImages = [],
  onRemoveExistingImage = null,
  removingImageId = null,
  selectedFiles = [],
  onSelectFiles,
  onRemoveSelectedFile,
  uploadProgress = 0,
  uploadError = '',
  serverError = '',
  isSubmitting = false,
  submitLabel = 'Save Draft Listing',
  onSubmit,
  onDirtyChange = null,
}) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(rentalFormSchema),
    defaultValues: initialValues || DEFAULT_VALUES,
  });

  useEffect(() => {
    if (initialValues) {
      reset(initialValues);
    }
  }, [initialValues, reset]);

  useEffect(() => {
    onDirtyChange?.(isDirty || selectedFiles.length > 0);
  }, [isDirty, selectedFiles.length, onDirtyChange]);

  const selectedCondition = watch('condition');
  const totalImageCount = existingImages.length + selectedFiles.length;
  const remainingSlots = Math.max(0, 5 - totalImageCount);

  const previewUrls = useMemo(
    () =>
      selectedFiles.map((file) => ({
        key: `${file.name}-${file.size}-${file.lastModified}`,
        name: file.name,
        url: URL.createObjectURL(file),
      })),
    [selectedFiles]
  );

  useEffect(() => {
    return () => {
      previewUrls.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [previewUrls]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
      {serverError && (
        <div
          role="alert"
          className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700"
        >
          {serverError}
        </div>
      )}

      {/* Section A: Basic Details */}
      <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-900">
            Section A — Basic Details
          </h2>
          <p className="text-xs text-neutral-500">
            Describe your item clearly so fellow students know what is included.
          </p>
        </div>

        <FormField label="Item Title" htmlFor="rental-title" required error={errors.title?.message}>
          <Input
            id="rental-title"
            placeholder="e.g. Casio FX-991EX Scientific Calculator"
            error={Boolean(errors.title)}
            {...register('title')}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Category"
            htmlFor="rental-category"
            required
            error={errors.category?.message}
          >
            <select
              id="rental-category"
              className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100"
              {...register('category')}
            >
              {RENTAL_CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Brand (Optional)" htmlFor="rental-brand" error={errors.brand?.message}>
            <Input
              id="rental-brand"
              placeholder="e.g. Casio, Canon, Texas Instruments"
              error={Boolean(errors.brand)}
              {...register('brand')}
            />
          </FormField>
        </div>

        <FormField
          label="Description"
          htmlFor="rental-description"
          required
          helperText="Minimum 20 characters. Mention accessories, batteries, cases, or usage notes."
          error={errors.description?.message}
        >
          <textarea
            id="rental-description"
            rows={4}
            placeholder="Describe condition, included accessories, and ideal academic/campus use..."
            className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-4 ${
              errors.description
                ? 'border-neutral-400 focus:border-neutral-500 focus:ring-neutral-200'
                : 'border-neutral-300 focus:border-brand-600 focus:ring-brand-100'
            }`}
            {...register('description')}
          />
        </FormField>
      </section>

      {/* Section B: Condition */}
      <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-900">Section B — Condition</h2>
          <p className="text-xs text-neutral-500">Select the honest physical state of your item.</p>
        </div>

        <input type="hidden" {...register('condition')} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {RENTAL_CONDITION_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setValue('condition', option.value, { shouldDirty: true, shouldValidate: true })}
              className={`rounded-xl border px-3 py-3 text-sm font-semibold transition-colors ${
                selectedCondition === option.value
                  ? 'border-brand-700 bg-brand-50 text-brand-700 ring-2 ring-brand-200'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        {errors.condition?.message && (
          <p className="text-xs font-medium text-neutral-600" role="alert">
            {errors.condition.message}
          </p>
        )}
      </section>

      {/* Section C: Pricing & Duration */}
      <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-900">
            Section C — Pricing & Rental Duration
          </h2>
          <p className="text-xs text-neutral-500">
            Enter amounts in Indian Rupees (₹). Values are stored safely as integer paise on the
            server.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            label="Per Day Price (₹)"
            htmlFor="rental-per-day"
            required
            error={errors.perDayRupees?.message}
          >
            <Input
              id="rental-per-day"
              type="number"
              min="1"
              step="0.01"
              placeholder="50"
              error={Boolean(errors.perDayRupees)}
              {...register('perDayRupees')}
            />
          </FormField>

          <FormField
            label="Per Week Price (₹, Optional)"
            htmlFor="rental-per-week"
            error={errors.perWeekRupees?.message}
          >
            <Input
              id="rental-per-week"
              type="number"
              min="1"
              step="0.01"
              placeholder="250"
              error={Boolean(errors.perWeekRupees)}
              {...register('perWeekRupees')}
            />
          </FormField>

          <FormField
            label="Security Deposit (₹)"
            htmlFor="rental-deposit"
            required
            error={errors.depositRupees?.message}
          >
            <Input
              id="rental-deposit"
              type="number"
              min="0"
              step="0.01"
              placeholder="500"
              error={Boolean(errors.depositRupees)}
              {...register('depositRupees')}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Minimum Rental Days"
            htmlFor="rental-min-days"
            required
            error={errors.minRentalDays?.message}
          >
            <Input
              id="rental-min-days"
              type="number"
              min="1"
              max="30"
              error={Boolean(errors.minRentalDays)}
              {...register('minRentalDays')}
            />
          </FormField>

          <FormField
            label="Maximum Rental Days"
            htmlFor="rental-max-days"
            required
            error={errors.maxRentalDays?.message}
          >
            <Input
              id="rental-max-days"
              type="number"
              min="1"
              max="30"
              error={Boolean(errors.maxRentalDays)}
              {...register('maxRentalDays')}
            />
          </FormField>
        </div>
      </section>

      {/* Section D: Photos */}
      <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-neutral-900">
              Section D — Product Photos ({totalImageCount}/5)
            </h2>
            <p className="text-xs text-neutral-500">
              JPEG, PNG, or WebP up to 5 MB each. At least 1 photo is required before publishing.
            </p>
          </div>
          {remainingSlots > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-100">
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              <span>Select Photos</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => {
                  onSelectFiles?.(Array.from(e.target.files || []));
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>

        {uploadError && (
          <div
            role="alert"
            className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-2.5 text-xs font-medium text-neutral-700"
          >
            {uploadError}
          </div>
        )}

        {uploadProgress > 0 && uploadProgress < 100 && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-medium text-neutral-600">
              <span className="inline-flex items-center gap-1.5">
                <UploadCloud className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                Uploading images...
              </span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
              <div
                className="h-full bg-brand-700 transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {(existingImages.length > 0 || previewUrls.length > 0) && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {existingImages.map((img) => (
              <div
                key={img.id}
                className="group relative aspect-square overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50"
              >
                  <img
                    src={resolveMediaUrl(img.url)}
                    alt={img.alt || 'Listing photo'}
                    className="h-full w-full object-contain object-center p-1"
                    style={{ filter: 'none', mixBlendMode: 'normal' }}
                  />
                {onRemoveExistingImage && (
                  <button
                    type="button"
                    disabled={removingImageId === img.id}
                    onClick={() => onRemoveExistingImage(img.id)}
                    className="absolute right-1.5 top-1.5 rounded-lg bg-neutral-900/80 p-1.5 text-white hover:bg-neutral-600 disabled:opacity-50"
                    aria-label="Remove existing photo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}

            {previewUrls.map((preview, idx) => (
              <div
                key={preview.key}
                className="relative aspect-square overflow-hidden rounded-xl border-2 border-dashed border-brand-300 bg-brand-50/40"
              >
                <img
                  src={preview.url}
                  alt={preview.name}
                  className="h-full w-full object-contain object-center p-1"
                  style={{ filter: 'none', mixBlendMode: 'normal' }}
                />
                <span className="absolute bottom-1.5 left-1.5 rounded bg-brand-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Queued
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveSelectedFile?.(idx)}
                  className="absolute right-1.5 top-1.5 rounded-lg bg-neutral-900/80 p-1.5 text-white hover:bg-neutral-600"
                  aria-label={`Remove ${preview.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section E: Pickup Information */}
      <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-900">
            Section E — Campus Pickup Information
          </h2>
          <p className="text-xs text-neutral-500">
            Specify a safe, college-approved public pickup spot (never share private home addresses).
          </p>
        </div>

        <FormField
          label="Campus Pickup Location"
          htmlFor="rental-pickup-location"
          required
          error={errors.pickupLocation?.message}
        >
          <Input
            id="rental-pickup-location"
            icon={MapPin}
            placeholder="e.g. Central Library Helpdesk, Main Block Ground Floor"
            error={Boolean(errors.pickupLocation)}
            {...register('pickupLocation')}
          />
        </FormField>

        <FormField
          label="Pickup Instructions (Optional)"
          htmlFor="rental-pickup-instructions"
          error={errors.pickupInstructions?.message}
        >
          <textarea
            id="rental-pickup-instructions"
            rows={2}
            placeholder="e.g. Available between 10 AM and 4 PM on college working days."
            className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-4 ${
              errors.pickupInstructions
                ? 'border-neutral-400 focus:border-neutral-500 focus:ring-neutral-200'
                : 'border-neutral-300 focus:border-brand-600 focus:ring-brand-100'
            }`}
            {...register('pickupInstructions')}
          />
        </FormField>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button type="submit" size="lg" isLoading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
