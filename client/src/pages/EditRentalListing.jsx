import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Eye, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { marketplaceApi } from '../features/marketplace/marketplaceApi.js';
import {
  LISTING_TYPE_OPTIONS,
  MARKETPLACE_CATEGORY_OPTIONS,
  STUDENT_CONDITION_OPTIONS,
} from '../features/marketplace/marketplaceSchemas.js';
import { RentalForm } from '../features/rentals/components/RentalForm.jsx';
import { RentalStatusBadge } from '../features/rentals/components/RentalStatusBadge.jsx';
import {
  useDeleteRentalImageMutation,
  useRentalDetailsQuery,
  useUpdateRentalMutation,
  useUploadRentalImagesMutation,
} from '../features/rentals/rentalHooks.js';
import {
  buildRentalPayload,
  paiseToRupeesInput,
  rupeesToPaise,
} from '../features/rentals/rentalSchemas.js';
import { useAuth } from '../hooks/useAuth.js';
import { resolveMediaUrl } from '../utils/formatters.js';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function EditRentalListing() {
  const { id } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const detailQuery = useRentalDetailsQuery(id);
  const updateMutation = useUpdateRentalMutation();
  const uploadImagesMutation = useUploadRentalImagesMutation();
  const deleteImageMutation = useDeleteRentalImageMutation();

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [serverError, setServerError] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [savingHybrid, setSavingHybrid] = useState(false);
  const [hybridForm, setHybridForm] = useState(null);

  const item = detailQuery.data?.data?.item;
  const isHybridListing = Boolean(
    item && (item.listingType === 'SALE' || item.listingType === 'SALE_AND_RENT')
  );

  useEffect(() => {
    if (!item || !isHybridListing) return;
    setHybridForm({
      title: item.title || '',
      description: item.description || '',
      category: item.category || 'ACADEMIC',
      subcategory: item.subcategory || '',
      brand: item.brand || '',
      condition: item.condition === 'NEW' ? 'LIKE_NEW' : item.condition || 'GOOD',
      listingType: item.listingType || 'SALE',
      salePriceRupees: paiseToRupeesInput(item.salePricePaise),
      perDayRupees: paiseToRupeesInput(item.pricing?.perDayPaise),
      perWeekRupees: paiseToRupeesInput(item.pricing?.perWeekPaise),
      depositRupees: paiseToRupeesInput(item.depositPaise ?? 0),
      stockQuantity: String(item.stockQuantity ?? 1),
      minRentalDays: String(item.minRentalDays ?? 1),
      maxRentalDays: String(item.maxRentalDays ?? 14),
      pickupLocation: item.pickupLocation || '',
      pickupInstructions: item.pickupInstructions || '',
    });
  }, [item, isHybridListing]);

  const initialValues = useMemo(() => {
    if (!item) return null;
    return {
      title: item.title || '',
      category: item.category || 'ACADEMIC',
      brand: item.brand || '',
      description: item.description || '',
      condition: item.condition || 'GOOD',
      perDayRupees: paiseToRupeesInput(item.pricing?.perDayPaise),
      perWeekRupees: paiseToRupeesInput(item.pricing?.perWeekPaise),
      depositRupees: paiseToRupeesInput(item.depositPaise),
      minRentalDays: item.minRentalDays ?? 1,
      maxRentalDays: item.maxRentalDays ?? 30,
      pickupLocation: item.pickupLocation || '',
      pickupInstructions: item.pickupInstructions || '',
    };
  }, [item]);

  if (detailQuery.isLoading) {
    return <Spinner fullHeight label="Loading listing editor..." />;
  }

  if (detailQuery.isError) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <ErrorState
          title="Unable to Load Listing for Editing"
          message={detailQuery.error?.message}
          onRetry={() => detailQuery.refetch()}
        />
        <div className="text-center">
          <Button as={Link} to="/dashboard/listings" variant="outline" size="sm">
            Back to My Listings
          </Button>
        </div>
      </div>
    );
  }

  const isOwner = item && user && String(item.ownerId) === String(user.id);
  if (!isOwner) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <ErrorState
          title="Ownership Required"
          message="You can only edit rental listings that belong to your own student account."
        />
        <div className="text-center">
          <Button as={Link} to="/dashboard/listings" variant="outline" size="sm">
            Back to My Listings
          </Button>
        </div>
      </div>
    );
  }

  if (item.status === 'ARCHIVED') {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-card">
        <RentalStatusBadge status={item.status} />
        <h2 className="mt-3 font-display text-xl font-bold text-neutral-900">
          Archived Listings Cannot Be Edited
        </h2>
        <p className="mt-1.5 text-sm text-neutral-600">
          This listing has been archived and is preserved for historical records only.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button as={Link} to="/dashboard/listings" variant="outline" size="sm">
            Back to My Listings
          </Button>
          <Button as={Link} to={`/rentals/${item.id}`} variant="primary" size="sm">
            View Archived Details
          </Button>
        </div>
      </div>
    );
  }

  function handleSelectFiles(newFiles) {
    setUploadError('');
    const existingCount = (item?.images?.length || 0) + selectedFiles.length;
    const nextList = [...selectedFiles];

    for (const file of newFiles) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        setUploadError('Only JPEG, PNG, and WebP images are supported.');
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setUploadError(`"${file.name}" exceeds the 5 MB image limit.`);
        continue;
      }
      const isDuplicate = nextList.some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified
      );
      if (isDuplicate) continue;

      if (existingCount + (nextList.length - selectedFiles.length) >= 5) {
        setUploadError('A listing can have at most 5 images.');
        break;
      }
      nextList.push(file);
    }

    setSelectedFiles(nextList);
  }

  async function handleRemoveExistingImage(imageId) {
    try {
      const res = await deleteImageMutation.mutateAsync({ id: item.id, imageId });
      if (res?.data?.autoPaused) {
        toast('Photo deleted. Listing was paused automatically because it has no images left.', {
          icon: '⚠️',
        });
      } else {
        toast.success('Photo removed.');
      }
      await detailQuery.refetch();
    } catch (error) {
      toast.error(error.message || 'Could not remove photo.');
    }
  }

  async function handleSaveChanges(formValues) {
    setServerError('');
    setUploadError('');
    const payload = buildRentalPayload(formValues);

    try {
      await updateMutation.mutateAsync({ id: item.id, payload });
    } catch (error) {
      setServerError(error.message || 'Unable to save listing changes.');
      return;
    }

    if (selectedFiles.length > 0) {
      try {
        setUploadProgress(10);
        await uploadImagesMutation.mutateAsync({
          id: item.id,
          files: selectedFiles,
          onUploadProgress: (evt) => {
            if (evt.total) {
              setUploadProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
            }
          },
        });
        setUploadProgress(100);
        setSelectedFiles([]);
      } catch (error) {
        setUploadProgress(0);
        setUploadError(
          error.message || 'Listing details saved, but new photos could not be uploaded.'
        );
        await detailQuery.refetch();
        return;
      }
    }

    await detailQuery.refetch();
    setHasUnsavedChanges(false);
    toast.success('Rental listing updated successfully!');
  }

  async function handleSaveHybridChanges(e) {
    e.preventDefault();
    if (!hybridForm || savingHybrid) return;
    setServerError('');
    setUploadError('');
    const offersSale =
      hybridForm.listingType === 'SALE' || hybridForm.listingType === 'SALE_AND_RENT';
    const offersRent =
      hybridForm.listingType === 'RENT' || hybridForm.listingType === 'SALE_AND_RENT';

    const payload = {
      title: hybridForm.title.trim(),
      description: hybridForm.description.trim(),
      category: hybridForm.category,
      subcategory: hybridForm.subcategory.trim(),
      brand: hybridForm.brand.trim(),
      condition: hybridForm.condition,
      listingType: hybridForm.listingType,
      salePricePaise: offersSale ? rupeesToPaise(hybridForm.salePriceRupees) : null,
      pricing: {
        perDayPaise: offersRent ? rupeesToPaise(hybridForm.perDayRupees) : null,
        perWeekPaise:
          offersRent && hybridForm.perWeekRupees !== ''
            ? rupeesToPaise(hybridForm.perWeekRupees)
            : null,
      },
      depositPaise: offersRent ? rupeesToPaise(hybridForm.depositRupees || '0') : 0,
      stockQuantity: Number(hybridForm.stockQuantity || 1),
      minRentalDays: Number(hybridForm.minRentalDays || 1),
      maxRentalDays: Number(hybridForm.maxRentalDays || 14),
      pickupLocation: hybridForm.pickupLocation.trim(),
      pickupInstructions: hybridForm.pickupInstructions.trim(),
    };

    setSavingHybrid(true);
    try {
      await marketplaceApi.updateListing(item.id, payload);
      if (selectedFiles.length > 0) {
        await marketplaceApi.uploadListingImages(item.id, selectedFiles);
        setSelectedFiles([]);
      }
      queryClient.invalidateQueries({ queryKey: ['marketplace'] });
      queryClient.invalidateQueries({ queryKey: ['rentals'] });
      await detailQuery.refetch();
      setHasUnsavedChanges(false);
      toast.success('Marketplace listing updated successfully!');
    } catch (error) {
      const msg = error?.message || 'Unable to save marketplace listing changes.';
      setServerError(msg);
      toast.error(msg);
    } finally {
      setSavingHybrid(false);
    }
  }

  if (isHybridListing && hybridForm) {
    const offersSale =
      hybridForm.listingType === 'SALE' || hybridForm.listingType === 'SALE_AND_RENT';
    const offersRent =
      hybridForm.listingType === 'RENT' || hybridForm.listingType === 'SALE_AND_RENT';

    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Button as={Link} to="/dashboard/marketplace" variant="ghost" size="sm" className="mb-2">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to My Marketplace
            </Button>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold text-on-surface">
                Edit Marketplace Listing
              </h1>
              <RentalStatusBadge status={item.status} />
            </div>
          </div>

          <Button as={Link} to={`/products/${item.id}`} variant="outline" size="sm">
            <Eye className="h-4 w-4" aria-hidden="true" />
            View Product Page
          </Button>
        </div>

        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-outline bg-surface px-4 py-3 text-sm text-on-surface"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSaveHybridChanges} className="space-y-5">
          <div className="cx-surface space-y-4 p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="hybrid-title" className="mb-1 block text-xs font-bold text-on-surface">
                  Product Title *
                </label>
                <input
                  id="hybrid-title"
                  required
                  value={hybridForm.title}
                  onChange={(e) => {
                    setHybridForm({ ...hybridForm, title: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-outline bg-background px-3.5 text-sm text-on-surface"
                />
              </div>

              <div>
                <label htmlFor="hybrid-cat" className="mb-1 block text-xs font-bold text-on-surface">
                  Category *
                </label>
                <select
                  id="hybrid-cat"
                  value={hybridForm.category}
                  onChange={(e) => {
                    setHybridForm({ ...hybridForm, category: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-outline bg-background px-3 text-sm text-on-surface"
                >
                  {MARKETPLACE_CATEGORY_OPTIONS.filter((c) => c.value !== 'ALL').map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="hybrid-cond" className="mb-1 block text-xs font-bold text-on-surface">
                  Condition *
                </label>
                <select
                  id="hybrid-cond"
                  value={hybridForm.condition}
                  onChange={(e) => {
                    setHybridForm({ ...hybridForm, condition: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-outline bg-background px-3 text-sm text-on-surface"
                >
                  {STUDENT_CONDITION_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="hybrid-type" className="mb-1 block text-xs font-bold text-on-surface">
                  Listing Mode *
                </label>
                <select
                  id="hybrid-type"
                  value={hybridForm.listingType}
                  onChange={(e) => {
                    setHybridForm({ ...hybridForm, listingType: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-outline bg-background px-3 text-sm text-on-surface"
                >
                  {LISTING_TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="hybrid-stock" className="mb-1 block text-xs font-bold text-on-surface">
                  Total Stock Quantity *
                </label>
                <input
                  id="hybrid-stock"
                  type="number"
                  min="1"
                  max="500"
                  required
                  value={hybridForm.stockQuantity}
                  onChange={(e) => {
                    setHybridForm({ ...hybridForm, stockQuantity: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-outline bg-background px-3.5 text-sm tabular-nums text-on-surface"
                />
              </div>

              {offersSale && (
                <div>
                  <label htmlFor="hybrid-sale-price" className="mb-1 block text-xs font-bold text-on-surface">
                    Sale Price (₹) *
                  </label>
                  <input
                    id="hybrid-sale-price"
                    type="number"
                    min="1"
                    required
                    value={hybridForm.salePriceRupees}
                    onChange={(e) => {
                      setHybridForm({ ...hybridForm, salePriceRupees: e.target.value });
                      setHasUnsavedChanges(true);
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-outline bg-background px-3.5 text-sm tabular-nums text-on-surface"
                  />
                </div>
              )}

              {offersRent && (
                <>
                  <div>
                    <label htmlFor="hybrid-rent-day" className="mb-1 block text-xs font-bold text-on-surface">
                      Daily Rate (₹/day) *
                    </label>
                    <input
                      id="hybrid-rent-day"
                      type="number"
                      min="1"
                      required
                      value={hybridForm.perDayRupees}
                      onChange={(e) => {
                        setHybridForm({ ...hybridForm, perDayRupees: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="min-h-[42px] w-full rounded-xl border border-outline bg-background px-3.5 text-sm tabular-nums text-on-surface"
                    />
                  </div>
                  <div>
                    <label htmlFor="hybrid-deposit" className="mb-1 block text-xs font-bold text-on-surface">
                      Security Deposit (₹)
                    </label>
                    <input
                      id="hybrid-deposit"
                      type="number"
                      min="0"
                      value={hybridForm.depositRupees}
                      onChange={(e) => {
                        setHybridForm({ ...hybridForm, depositRupees: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="min-h-[42px] w-full rounded-xl border border-outline bg-background px-3.5 text-sm tabular-nums text-on-surface"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label htmlFor="hybrid-pickup" className="mb-1 block text-xs font-bold text-on-surface">
                  Campus Pickup Location *
                </label>
                <input
                  id="hybrid-pickup"
                  required
                  value={hybridForm.pickupLocation}
                  onChange={(e) => {
                    setHybridForm({ ...hybridForm, pickupLocation: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-outline bg-background px-3.5 text-sm text-on-surface"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="hybrid-desc" className="mb-1 block text-xs font-bold text-on-surface">
                  Description *
                </label>
                <textarea
                  id="hybrid-desc"
                  rows={4}
                  required
                  value={hybridForm.description}
                  onChange={(e) => {
                    setHybridForm({ ...hybridForm, description: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  className="w-full rounded-xl border border-outline bg-background p-3.5 text-sm text-on-surface"
                />
              </div>
            </div>
          </div>

          <div className="cx-surface space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-on-surface">
                Product Photos ({item.images?.length || 0}/5)
              </h2>
              {(item.images?.length || 0) + selectedFiles.length < 5 && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline bg-background px-3.5 py-2 text-xs font-bold text-on-surface">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Photos
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => handleSelectFiles(Array.from(e.target.files || []))}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
            {uploadError && <p className="text-xs font-medium text-on-surface">{uploadError}</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {(item.images || []).map((img) => (
                <div
                  key={img.id}
                  className="relative overflow-hidden rounded-xl border border-outline bg-background p-2"
                >
                  <img
                    src={resolveMediaUrl(img.url)}
                    alt={img.alt || item.title}
                    className="aspect-square w-full object-contain"
                  />
                  <button
                    type="button"
                    aria-label="Remove listing photo"
                    onClick={() => handleRemoveExistingImage(img.id)}
                    className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md border border-outline bg-surface text-on-surface"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
            {selectedFiles.length > 0 && (
              <p className="text-xs text-secondary-text">
                {selectedFiles.length} new image(s) queued to upload on save.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <Button as={Link} to="/dashboard/marketplace" variant="outline">
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={savingHybrid}>
              Save Marketplace Changes
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button as={Link} to="/dashboard/listings" variant="ghost" size="sm" className="mb-2">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to My Listings
          </Button>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-on-surface">Edit Rental Listing</h1>
            <RentalStatusBadge status={item.status} />
          </div>
        </div>

        <Button as={Link} to={`/rentals/${item.id}`} variant="outline" size="sm">
          <Eye className="h-4 w-4" aria-hidden="true" />
          View Listing
        </Button>
      </div>

      {hasUnsavedChanges && (
        <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-2.5 text-xs font-medium text-neutral-800">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>You have unsaved changes. Click &ldquo;Save Changes&rdquo; below to apply them.</span>
        </div>
      )}

      <RentalForm
        initialValues={initialValues}
        existingImages={item.images || []}
        onRemoveExistingImage={handleRemoveExistingImage}
        removingImageId={deleteImageMutation.variables?.imageId}
        selectedFiles={selectedFiles}
        onSelectFiles={handleSelectFiles}
        onRemoveSelectedFile={(idx) =>
          setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
        }
        uploadProgress={uploadProgress}
        uploadError={uploadError}
        serverError={serverError}
        isSubmitting={updateMutation.isPending || uploadImagesMutation.isPending}
        submitLabel="Save Changes"
        onSubmit={handleSaveChanges}
        onDirtyChange={setHasUnsavedChanges}
      />
    </div>
  );
}
