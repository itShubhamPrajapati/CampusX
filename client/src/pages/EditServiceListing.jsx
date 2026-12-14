import { useState } from 'react';
import { ArrowLeft, Rocket } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { ServiceForm } from '../features/services/components/ServiceForm.jsx';
import { ServiceStatusBadge } from '../features/services/components/ServiceStatusBadge.jsx';
import {
  useDeleteServiceImageMutation,
  usePublishServiceMutation,
  useServiceDetailsQuery,
  useUpdateServiceMutation,
  useUploadServiceImagesMutation,
} from '../features/services/serviceHooks.js';
import { buildServicePayload } from '../features/services/serviceSchemas.js';

export function EditServiceListing() {
  const { id } = useParams();
  const navigate = useNavigate();
  const detailQuery = useServiceDetailsQuery(id);
  const updateMutation = useUpdateServiceMutation();
  const uploadMutation = useUploadServiceImagesMutation();
  const deleteImageMutation = useDeleteServiceImageMutation();
  const publishMutation = usePublishServiceMutation();

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadError, setUploadError] = useState('');
  const [serverError, setServerError] = useState('');

  if (detailQuery.isLoading) {
    return <Spinner fullHeight label="Loading service listing..." />;
  }

  if (detailQuery.isError) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState
          title="Could Not Load Service"
          message={detailQuery.error?.message}
          onRetry={() => detailQuery.refetch()}
        />
      </div>
    );
  }

  const service = detailQuery.data?.data?.service;

  if (service.status === 'ARCHIVED') {
    return (
      <div className="cx-surface mx-auto max-w-xl space-y-4 p-6 text-center">
        <ServiceStatusBadge status={service.status} />
        <h1 className="font-display text-xl font-bold text-on-surface">
          Archived Service Cannot Be Edited
        </h1>
        <p className="text-xs text-neutral-600">
          Archived services remain preserved for historical service orders.
        </p>
        <Button as={Link} to="/dashboard/services" variant="outline" size="sm">
          Back to My Services
        </Button>
      </div>
    );
  }

  function handleSelectFiles(newFiles) {
    setUploadError('');
    const existingCount = (service?.galleryImages?.length || 0) + selectedFiles.length;
    const nextList = [...selectedFiles];
    for (const file of newFiles) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setUploadError('Only JPEG, PNG, and WebP images are permitted.');
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setUploadError(`"${file.name}" exceeds the 5 MB limit.`);
        continue;
      }
      if (existingCount + (nextList.length - selectedFiles.length) >= 5) {
        setUploadError('Maximum 5 images per service.');
        break;
      }
      nextList.push(file);
    }
    setSelectedFiles(nextList);
  }

  async function handleRemoveExistingImage(imageId) {
    try {
      await deleteImageMutation.mutateAsync({ id: service.id, imageId });
      toast.success('Image removed.');
    } catch (error) {
      toast.error(error?.message || 'Unable to remove image.');
    }
  }

  async function handleSave(formValues) {
    setServerError('');
    try {
      const payload = buildServicePayload(formValues);
      await updateMutation.mutateAsync({ id: service.id, payload });
      if (selectedFiles.length > 0) {
        await uploadMutation.mutateAsync({ id: service.id, files: selectedFiles });
        setSelectedFiles([]);
      }
      toast.success('Service listing updated!');
    } catch (error) {
      setServerError(error?.message || 'Could not update service listing.');
    }
  }

  async function handlePublish() {
    try {
      await publishMutation.mutateAsync(service.id);
      toast.success('Service published to campus marketplace!');
      navigate(`/services/${service.id}`);
    } catch (error) {
      toast.error(error?.message || 'Unable to publish service.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to="/dashboard/services" variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Services
        </Button>
        <div className="flex items-center gap-2">
          <ServiceStatusBadge status={service.status} />
          {service.status === 'DRAFT' && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={publishMutation.isPending}
              onClick={handlePublish}
            >
              <Rocket className="h-4 w-4" aria-hidden="true" />
              Publish Service
            </Button>
          )}
        </div>
      </div>

      <div className="cx-surface p-5 sm:p-6">
        <h1 className="font-display text-2xl font-bold text-on-surface">Edit Service Listing</h1>
        <p className="mt-1 text-sm text-secondary-text">
          Update service pricing, deliverables, turnaround time, and showcase media.
        </p>
      </div>

      <ServiceForm
        initialService={service}
        selectedFiles={selectedFiles}
        existingImages={service.galleryImages || []}
        onSelectFiles={handleSelectFiles}
        onRemoveSelectedFile={(idx) =>
          setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
        }
        onRemoveExistingImage={handleRemoveExistingImage}
        uploadError={uploadError}
        serverError={serverError}
        isSubmitting={updateMutation.isPending || uploadMutation.isPending}
        submitLabel="Save Changes"
        onSubmitForm={handleSave}
      />
    </div>
  );
}
