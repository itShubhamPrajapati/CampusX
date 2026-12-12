import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, PlusCircle, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { PortfolioGallery } from '../features/services/components/PortfolioGallery.jsx';
import { ProviderProfileForm } from '../features/services/components/ProviderProfileForm.jsx';
import { ProviderProfileHeader } from '../features/services/components/ProviderProfileHeader.jsx';
import {
  useAddPortfolioItemMutation,
  useCreateProviderProfileMutation,
  useMyProviderProfileQuery,
  useRemovePortfolioItemMutation,
  useUpdateProviderProfileMutation,
} from '../features/services/serviceHooks.js';
import { portfolioItemFormSchema } from '../features/services/serviceSchemas.js';

export function ServiceProviderProfile() {
  const profileQuery = useMyProviderProfileQuery();
  const createMutation = useCreateProviderProfileMutation();
  const updateMutation = useUpdateProviderProfileMutation();
  const addPortfolioMutation = useAddPortfolioItemMutation();
  const removePortfolioMutation = useRemovePortfolioItemMutation();

  const [portfolioFile, setPortfolioFile] = useState(null);
  const [portfolioFileError, setPortfolioFileError] = useState('');
  const [removingId, setRemovingId] = useState(null);

  const portfolioForm = useForm({
    resolver: zodResolver(portfolioItemFormSchema),
    defaultValues: { title: '', description: '' },
  });

  if (profileQuery.isLoading) {
    return (
      <PageContainer className="py-12">
        <Spinner fullHeight label="Loading service provider profile..." />
      </PageContainer>
    );
  }

  if (profileQuery.isError) {
    return (
      <PageContainer className="py-12">
        <ErrorState
          title="Could Not Load Provider Profile"
          message={profileQuery.error?.message}
          onRetry={() => profileQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const profile = profileQuery.data?.data?.profile || null;

  async function handleSaveProfile(payload) {
    try {
      if (!profile) {
        await createMutation.mutateAsync(payload);
        toast.success('Service provider profile created!');
      } else {
        await updateMutation.mutateAsync(payload);
        toast.success('Service provider profile updated!');
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to save provider profile.');
    }
  }

  function handleSelectPortfolioFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPortfolioFileError('Only JPEG, PNG, or WebP images are permitted.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPortfolioFileError('Portfolio image must be 5 MB or smaller.');
      return;
    }
    setPortfolioFileError('');
    setPortfolioFile(file);
  }

  async function handleAddPortfolio(values) {
    if (!portfolioFile) {
      setPortfolioFileError('Please select a showcase image (JPEG, PNG, or WebP).');
      return;
    }
    try {
      await addPortfolioMutation.mutateAsync({
        title: values.title,
        description: values.description,
        file: portfolioFile,
      });
      toast.success('Portfolio sample uploaded!');
      portfolioForm.reset();
      setPortfolioFile(null);
    } catch (error) {
      toast.error(error?.message || 'Could not upload portfolio sample.');
    }
  }

  async function handleRemovePortfolio(itemId) {
    setRemovingId(itemId);
    try {
      await removePortfolioMutation.mutateAsync(itemId);
      toast.success('Portfolio sample removed.');
    } catch (error) {
      toast.error(error?.message || 'Could not remove portfolio sample.');
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <PageContainer className="py-8 sm:py-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button as={Link} to="/dashboard/services" variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            My Services Dashboard
          </Button>
          <Button as={Link} to="/dashboard/services/new" variant="primary" size="sm">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Post a Service
          </Button>
        </div>

        {profile && <ProviderProfileHeader profile={profile} />}

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
          <h2 className="font-display text-lg font-bold text-neutral-900">
            {profile ? 'Edit Skills & Provider Bio' : 'Create Your Service Provider Profile'}
          </h2>
          <p className="mt-1 mb-5 text-xs text-neutral-600">
            Showcase your skills and bio to students in your college. You do not need a separate
            account to offer services.
          </p>
          <ProviderProfileForm
            initialProfile={profile}
            isSubmitting={createMutation.isPending || updateMutation.isPending}
            onSave={handleSaveProfile}
          />
        </div>

        {profile && (
          <div className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card">
            <div>
              <h3 className="font-display text-lg font-bold text-neutral-900">
                Portfolio Showcase ({profile.portfolio?.length || 0}/8)
              </h3>
              <p className="mt-0.5 text-xs text-neutral-600">
                Upload samples of designs, slides, posters, or UI projects that you own.
              </p>
            </div>

            <PortfolioGallery
              portfolio={profile.portfolio}
              canDelete
              isRemovingId={removingId}
              onRemove={handleRemovePortfolio}
            />

            {(profile.portfolio?.length || 0) < 8 && (
              <form
                onSubmit={portfolioForm.handleSubmit(handleAddPortfolio)}
                className="space-y-4 border-t border-neutral-100 pt-5"
                noValidate
              >
                <h4 className="text-sm font-bold text-neutral-900">Add Portfolio Sample</h4>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    label="Sample Title"
                    htmlFor="portfolio-title"
                    required
                    error={portfolioForm.formState.errors.title?.message}
                  >
                    <Input
                      id="portfolio-title"
                      placeholder="e.g., Robotics Club Tech Fest Poster"
                      {...portfolioForm.register('title')}
                    />
                  </FormField>

                  <FormField
                    label="Short Note (Optional)"
                    htmlFor="portfolio-desc"
                    error={portfolioForm.formState.errors.description?.message}
                  >
                    <Input
                      id="portfolio-desc"
                      placeholder="e.g., Designed in Figma for 2026 Symposium"
                      {...portfolioForm.register('description')}
                    />
                  </FormField>
                </div>

                <div>
                  <label
                    htmlFor="portfolio-file-input"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
                  >
                    <Upload className="h-4 w-4 text-brand-700" aria-hidden="true" />
                    Choose Showcase Image
                  </label>
                  <input
                    id="portfolio-file-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSelectPortfolioFile}
                    className="hidden"
                  />
                  {portfolioFile && (
                    <span className="ml-3 text-xs text-neutral-600">{portfolioFile.name}</span>
                  )}
                  {portfolioFileError && (
                    <p className="mt-1 text-xs font-medium text-neutral-600">{portfolioFileError}</p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  isLoading={addPortfolioMutation.isPending}
                >
                  Upload Portfolio Item
                </Button>
              </form>
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
