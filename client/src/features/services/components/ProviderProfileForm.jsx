import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { providerProfileFormSchema } from '../serviceSchemas.js';

export function ProviderProfileForm({ initialProfile = null, isSubmitting = false, onSave }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(providerProfileFormSchema),
    defaultValues: {
      headline: initialProfile?.headline || '',
      bio: initialProfile?.bio || '',
      skillsText: (initialProfile?.skills || []).join(', '),
      isAvailable: initialProfile ? Boolean(initialProfile.isAvailable) : true,
    },
  });

  useEffect(() => {
    if (initialProfile) {
      reset({
        headline: initialProfile.headline || '',
        bio: initialProfile.bio || '',
        skillsText: (initialProfile.skills || []).join(', '),
        isAvailable: Boolean(initialProfile.isAvailable),
      });
    }
  }, [initialProfile, reset]);

  function onValid(values) {
    const skills = String(values.skillsText || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    onSave({
      headline: values.headline.trim(),
      bio: (values.bio || '').trim(),
      skills,
      isAvailable: Boolean(values.isAvailable),
    });
  }

  return (
    <form onSubmit={handleSubmit(onValid)} className="space-y-4" noValidate>
      <FormField
        label="Professional Headline"
        htmlFor="provider-headline"
        required
        error={errors.headline?.message}
        hint="Short tagline shown on your services (e.g., BSc CS Senior | UI/UX & Pitch Deck Designer)."
      >
        <Input
          id="provider-headline"
          placeholder="e.g., Technical Presentation & Poster Designer"
          error={Boolean(errors.headline)}
          {...register('headline')}
        />
      </FormField>

      <FormField
        label="About Your Campus Skills (Bio)"
        htmlFor="provider-bio"
        error={errors.bio?.message}
      >
        <textarea
          id="provider-bio"
          rows={4}
          placeholder="Share your tools, past campus club projects, or tutoring strengths..."
          className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          {...register('bio')}
        />
      </FormField>

      <FormField
        label="Skills (comma-separated, up to 10)"
        htmlFor="provider-skills"
        error={errors.skillsText?.message}
      >
        <Input
          id="provider-skills"
          placeholder="e.g., Figma, PowerPoint, Canva, React, LaTeX"
          {...register('skillsText')}
        />
      </FormField>

      <label className="flex items-center gap-2.5 text-sm font-medium text-neutral-700">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-neutral-300 text-brand-700"
          {...register('isAvailable')}
        />
        Currently available to accept new campus service orders
      </label>

      <Button type="submit" variant="primary" isLoading={isSubmitting}>
        {initialProfile ? 'Update Provider Profile' : 'Create Provider Profile'}
      </Button>
    </form>
  );
}
