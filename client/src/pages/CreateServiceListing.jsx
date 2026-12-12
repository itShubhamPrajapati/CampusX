import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, Rocket } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import Stepper, { Step } from '../components/ui/Stepper.jsx';
import { ServiceForm } from '../features/services/components/ServiceForm.jsx';
import { ServiceGallery } from '../features/services/components/ServiceGallery.jsx';
import { ServicePrice } from '../features/services/components/ServicePrice.jsx';
import { ServiceStatusBadge } from '../features/services/components/ServiceStatusBadge.jsx';
import {
  useCreateServiceMutation,
  useDeleteServiceImageMutation,
  usePublishServiceMutation,
  useUpdateServiceMutation,
  useUploadServiceImagesMutation,
} from '../features/services/serviceHooks.js';
import { buildServicePayload } from '../features/services/serviceSchemas.js';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function CreateServiceListing() {
  const navigate = useNavigate();
  const createMutation = useCreateServiceMutation();
  const updateMutation = useUpdateServiceMutation();
  const uploadMutation = useUploadServiceImagesMutation();
  const deleteImageMutation = useDeleteServiceImageMutation();
  const publishMutation = usePublishServiceMutation();

  const [savedDraft, setSavedDraft] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [serverError, setServerError] = useState('');
  const [reviewMode, setReviewMode] = useState(false);

  function handleSelectFiles(newFiles) {
    setUploadError('');
    const existingCount = (savedDraft?.galleryImages?.length || 0) + selectedFiles.length;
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
      if (existingCount + (nextList.length - selectedFiles.length) >= 5) {
        setUploadError('You can attach at most 5 showcase images per service.');
        break;
      }
      nextList.push(file);
    }
    setSelectedFiles(nextList);
  }

  async function handleRemoveExistingImage(imageId) {
    if (!savedDraft) return;
    try {
      const res = await deleteImageMutation.mutateAsync({ id: savedDraft.id, imageId });
      if (res?.data?.service) {
        setSavedDraft(res.data.service);
      }
      toast.success('Image removed.');
    } catch (error) {
      toast.error(error?.message || 'Unable to remove image.');
    }
  }

  async function handleSaveDraft(formValues) {
    setServerError('');
    setUploadError('');
    const payload = buildServicePayload(formValues);

    let draft = savedDraft;
    try {
      if (!draft) {
        const created = await createMutation.mutateAsync(payload);
        draft = created?.data?.service;
      } else {
        const updated = await updateMutation.mutateAsync({ id: draft.id, payload });
        draft = updated?.data?.service;
      }

      if (draft && selectedFiles.length > 0) {
        setUploadProgress(15);
        const uploadedRes = await uploadMutation.mutateAsync({
          id: draft.id,
          files: selectedFiles,
          onUploadProgress: (evt) => {
            if (evt.total) {
              setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
            }
          },
        });
        draft = uploadedRes?.data?.service || draft;
        setSelectedFiles([]);
      }

      setSavedDraft(draft);
      setReviewMode(true);
      toast.success('Draft saved! Review preview below before publishing.');
    } catch (error) {
      setServerError(error?.message || 'Could not save service draft.');
    } finally {
      setUploadProgress(0);
    }
  }

  async function handlePublish() {
    if (!savedDraft) return;
    try {
      const res = await publishMutation.mutateAsync(savedDraft.id);
      toast.success(res.message || 'Service published!');
      navigate(`/services/${savedDraft.id}`);
    } catch (error) {
      toast.error(error?.message || 'Upload at least one image before publishing.');
    }
  }

  const isSaving =
    createMutation.isPending || updateMutation.isPending || uploadMutation.isPending;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to="/dashboard/services" variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Services
        </Button>
        <div className="flex items-center gap-2">
          <Badge variant="indigo">Draft → Media → Preview → Publish</Badge>
          {savedDraft && <ServiceStatusBadge status={savedDraft.status} />}
        </div>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
        <h2 className="font-display text-2xl font-bold text-neutral-900">
          Create Student Micro-Service
        </h2>
        <p className="mt-1 text-sm text-neutral-600">
          Listings begin safely as a DRAFT so you can upload showcase media and preview before going
          live to students in your college.
        </p>
        <div className="mt-4">
          <Stepper
            step={reviewMode && savedDraft ? 2 : 1}
            showFooter={false}
            disableStepIndicators
            frame={false}
            theme="light"
            width="100%"
            radius={14}
            aria-label="Service listing creation progress"
          >
            <Step title="Service & Media" />
            <Step title="Preview Draft" />
            <Step title="Publish Live" />
          </Stepper>
        </div>
      </div>

      {reviewMode && savedDraft && (
        <div className="space-y-4 rounded-2xl border border-neutral-200 bg-neutral-50/50 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-neutral-900">
              <Eye className="h-5 w-5 text-neutral-700" aria-hidden="true" />
              <h3 className="font-display text-lg font-bold">Service Preview Ready</h3>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setReviewMode(false)}>
              Edit Draft Details
            </Button>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <ServiceGallery
              thumbnailUrl={savedDraft.thumbnailUrl}
              galleryImages={savedDraft.galleryImages}
              title={savedDraft.title}
            />
            <div className="space-y-2 text-sm">
              <p className="font-display text-xl font-bold text-neutral-900">{savedDraft.title}</p>
              <ServicePrice paise={savedDraft.pricing?.fixedPricePaise} className="text-xl" />
              <p className="text-xs text-neutral-600">
                Delivery: {savedDraft.deliveryDays} day(s) • Revisions: {savedDraft.revisionsAllowed}
              </p>
              <p className="text-xs leading-relaxed text-neutral-700">{savedDraft.description}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              type="button"
              variant="primary"
              isLoading={publishMutation.isPending}
              onClick={handlePublish}
            >
              <Rocket className="h-4 w-4" aria-hidden="true" />
              Publish Service Now
            </Button>
            <Button as={Link} to="/dashboard/services" variant="ghost" size="sm">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Keep as Draft
            </Button>
          </div>
        </div>
      )}

      <ServiceForm
        initialService={savedDraft}
        selectedFiles={selectedFiles}
        existingImages={savedDraft?.galleryImages || []}
        onSelectFiles={handleSelectFiles}
        onRemoveSelectedFile={(idx) =>
          setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
        }
        onRemoveExistingImage={handleRemoveExistingImage}
        uploadProgress={uploadProgress}
        uploadError={uploadError}
        serverError={serverError}
        isSubmitting={isSaving}
        submitLabel={savedDraft ? 'Update Draft & Refresh Preview' : 'Save Draft & Preview'}
        onSubmitForm={handleSaveDraft}
      />
    </div>
  );
}
