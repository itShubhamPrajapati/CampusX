import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Eye } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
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
} from '../features/rentals/rentalSchemas.js';
import { useAuth } from '../hooks/useAuth.js';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function EditRentalListing() {
  const { id } = useParams();
  const { user } = useAuth();
  const detailQuery = useRentalDetailsQuery(id);
  const updateMutation = useUpdateRentalMutation();
  const uploadImagesMutation = useUploadRentalImagesMutation();
  const deleteImageMutation = useDeleteRentalImageMutation();

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [serverError, setServerError] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const item = detailQuery.data?.data?.item;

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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button as={Link} to="/dashboard/listings" variant="ghost" size="sm" className="mb-2">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to My Listings
          </Button>
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-2xl font-bold text-neutral-900">Edit Rental Listing</h2>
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
