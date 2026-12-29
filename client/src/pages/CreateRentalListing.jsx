import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, Rocket } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import Stepper, { Step } from '../components/ui/Stepper.jsx';
import { RentalForm } from '../features/rentals/components/RentalForm.jsx';
import { RentalImageGallery } from '../features/rentals/components/RentalImageGallery.jsx';
import { RentalPrice } from '../features/rentals/components/RentalPrice.jsx';
import { RentalStatusBadge } from '../features/rentals/components/RentalStatusBadge.jsx';
import {
  useCreateRentalMutation,
  useDeleteRentalImageMutation,
  usePublishRentalMutation,
  useUpdateRentalMutation,
  useUploadRentalImagesMutation,
} from '../features/rentals/rentalHooks.js';
import { buildRentalPayload } from '../features/rentals/rentalSchemas.js';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function CreateRentalListing() {
  const navigate = useNavigate();
  const createMutation = useCreateRentalMutation();
  const updateMutation = useUpdateRentalMutation();
  const uploadImagesMutation = useUploadRentalImagesMutation();
  const deleteImageMutation = useDeleteRentalImageMutation();
  const publishMutation = usePublishRentalMutation();

  const [savedDraft, setSavedDraft] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [serverError, setServerError] = useState('');
  const [reviewMode, setReviewMode] = useState(false);

  function handleSelectFiles(newFiles) {
    setUploadError('');
    const existingCount = (savedDraft?.images?.length || 0) + selectedFiles.length;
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
      if (isDuplicate) {
        continue;
      }
      if (existingCount + (nextList.length - selectedFiles.length) >= 5) {
        setUploadError('You can attach a maximum of 5 images per listing.');
        break;
      }
      nextList.push(file);
    }

    setSelectedFiles(nextList);
  }

  function handleRemoveSelectedFile(index) {
    setUploadError('');
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleRemoveExistingImage(imageId) {
    if (!savedDraft) return;
    try {
      const res = await deleteImageMutation.mutateAsync({ id: savedDraft.id, imageId });
      if (res?.data?.item) {
        setSavedDraft(res.data.item);
      }
      toast.success('Photo removed.');
    } catch (error) {
      toast.error(error.message || 'Could not remove photo.');
    }
  }

  async function handleSaveDraft(formValues) {
    setServerError('');
    setUploadError('');
    const payload = buildRentalPayload(formValues);

    let currentDraft = savedDraft;
    try {
      if (!currentDraft) {
        const created = await createMutation.mutateAsync(payload);
        currentDraft = created?.data?.item;
      } else {
        const updated = await updateMutation.mutateAsync({
          id: currentDraft.id,
          payload,
        });
        currentDraft = updated?.data?.item;
      }
      setSavedDraft(currentDraft);
    } catch (error) {
      setServerError(error.message || 'Unable to save draft listing.');
      return;
    }

    if (selectedFiles.length > 0 && currentDraft) {
      try {
        setUploadProgress(10);
        const uploaded = await uploadImagesMutation.mutateAsync({
          id: currentDraft.id,
          files: selectedFiles,
          onUploadProgress: (evt) => {
            if (evt.total) {
              setUploadProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
            }
          },
        });
        setUploadProgress(100);
        setSelectedFiles([]);
        if (uploaded?.data?.item) {
          setSavedDraft(uploaded.data.item);
        }
      } catch (error) {
        setUploadProgress(0);
        setUploadError(
          error.message ||
            'Draft details were saved, but image upload failed. Retry uploading photos below.'
        );
        return;
      }
    }

    toast.success('Draft saved! Review your listing and publish when ready.');
    setReviewMode(true);
  }

  async function handlePublish() {
    if (!savedDraft) return;
    try {
      const res = await publishMutation.mutateAsync(savedDraft.id);
      toast.success('Listing published to your college marketplace!');
      navigate(`/rentals/${res?.data?.item?.id || savedDraft.id}`, { replace: true });
    } catch (error) {
      toast.error(error.message || 'Unable to publish listing.');
    }
  }

  const isBusy =
    createMutation.isPending || updateMutation.isPending || uploadImagesMutation.isPending;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button as={Link} to="/dashboard/listings" variant="ghost" size="sm" className="mb-2">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to My Listings
          </Button>
          <div className="flex items-center gap-2">
            <Badge variant="indigo">Step-by-Step Draft & Publish</Badge>
            {savedDraft && <RentalStatusBadge status={savedDraft.status} />}
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-on-surface">
            Add a Rental Item
          </h1>
        </div>
      </div>

      <Stepper
        step={reviewMode && savedDraft ? 2 : 1}
        showFooter={false}
        disableStepIndicators
        theme="light"
        width="100%"
        radius={16}
        aria-label="Rental listing creation progress"
      >
        <Step title="Details & Photos" />
        <Step title="Preview Draft" />
        <Step title="Publish Live" />
      </Stepper>

      {reviewMode && savedDraft ? (
        <div className="space-y-6 rounded-xl border border-outline bg-surface p-6">
          <div className="flex items-start gap-3 rounded-lg border border-success/25 bg-success-container p-4 text-sm text-on-success-container">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
            <div>
              <p className="font-semibold">Draft Saved Successfully</p>
              <p className="mt-0.5 text-xs">
                Review your listing details below. Publishing makes it visible to verified students
                in your college.
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <RentalImageGallery
              images={savedDraft.images}
              title={savedDraft.title}
              resetKey={savedDraft.id}
            />
            <div className="space-y-3">
              <RentalStatusBadge status={savedDraft.status} />
              <h3 className="font-display text-xl font-bold text-on-surface">{savedDraft.title}</h3>
              <p className="text-sm text-secondary-text">{savedDraft.description}</p>
              <div className="tabular-nums">
                <RentalPrice
                  perDayPaise={savedDraft.pricing?.perDayPaise}
                  perWeekPaise={savedDraft.pricing?.perWeekPaise}
                  depositPaise={savedDraft.depositPaise}
                />
              </div>
              <p className="text-xs text-secondary-text">
                Pickup: <span className="font-semibold text-on-surface">{savedDraft.pickupLocation}</span>
              </p>
            </div>
          </div>

          {(!savedDraft.images || savedDraft.images.length === 0) && (
            <div className="rounded-lg border border-warning/30 bg-warning-container p-3 text-xs font-medium text-on-warning-container">
              At least 1 product image is required before publishing. Click &ldquo;Edit Draft&rdquo;
              to attach photos.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline pt-4">
            <Button type="button" variant="outline" onClick={() => setReviewMode(false)}>
              Edit Draft Details / Photos
            </Button>

            <div className="flex flex-wrap gap-2">
              <Button as={Link} to="/dashboard/listings" variant="ghost">
                <Eye className="h-4 w-4" aria-hidden="true" />
                Keep as Draft
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={!savedDraft.images || savedDraft.images.length === 0}
                isLoading={publishMutation.isPending}
                onClick={handlePublish}
              >
                <Rocket className="h-4 w-4" aria-hidden="true" />
                Publish Listing Now
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <RentalForm
          existingImages={savedDraft?.images || []}
          onRemoveExistingImage={handleRemoveExistingImage}
          removingImageId={deleteImageMutation.variables?.imageId}
          selectedFiles={selectedFiles}
          onSelectFiles={handleSelectFiles}
          onRemoveSelectedFile={handleRemoveSelectedFile}
          uploadProgress={uploadProgress}
          uploadError={uploadError}
          serverError={serverError}
          isSubmitting={isBusy}
          submitLabel={savedDraft ? 'Save Draft & Review' : 'Create Draft & Continue'}
          onSubmit={handleSaveDraft}
        />
      )}
    </div>
  );
}
