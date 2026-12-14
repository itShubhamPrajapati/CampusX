import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, LogOut, ShieldCheck, User } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { authApi } from '../features/auth/authApi.js';
import { profileUpdateSchema } from '../features/auth/authSchemas.js';
import { formatAcademicYear, getVerificationBadgeMeta } from '../features/auth/authUtils.js';
import { useAuth } from '../hooks/useAuth.js';

export function Profile() {
  const { user, updateUserState, logout } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      fullName: user?.fullName || '',
      department: user?.department || '',
    },
  });

  async function onSubmit(values) {
    setServerError('');
    try {
      const payload = { fullName: values.fullName };
      if (values.department) {
        payload.department = values.department;
      }
      const response = await authApi.updateProfile(payload);
      if (response?.data?.user) {
        updateUserState(response.data.user);
      }
      toast.success('Profile updated successfully.');
    } catch (error) {
      setServerError(error.message || 'Unable to update profile.');
    }
  }

  async function handleLogout() {
    await logout();
    toast.success('Signed out.');
    navigate('/login', { replace: true });
  }

  const badgeMeta = getVerificationBadgeMeta(user);

  return (
    <PageContainer className="cx-enter py-10 sm:py-14">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="cx-surface flex min-w-0 flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div className="min-w-0">
            <Badge variant={badgeMeta.variant}>{badgeMeta.label}</Badge>
            <h1 className="mt-2 truncate font-display text-2xl font-bold text-on-surface">
              {user?.fullName}
            </h1>
            <p className="truncate text-sm text-secondary-text">{user?.email}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {user?.role === 'STUDENT' && user?.verificationStatus !== 'VERIFIED' && (
              <Button as={Link} to="/verification-pending" variant="secondary" size="sm">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Verification Status
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Logout
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-outline bg-surface p-6">
          <h2 className="font-display text-lg font-bold text-on-surface">Account Details</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-lg border border-outline bg-background p-3">
              <dt className="text-xs text-secondary-text">Role</dt>
              <dd className="mt-0.5 font-semibold text-on-surface">{user?.role}</dd>
            </div>
            <div className="rounded-lg border border-outline bg-background p-3">
              <dt className="text-xs text-secondary-text">College</dt>
              <dd className="mt-0.5 font-semibold text-on-surface">
                {user?.college?.name || 'Manual Verification'}
              </dd>
            </div>
            <div className="rounded-lg border border-outline bg-background p-3">
              <dt className="text-xs text-secondary-text">Student ID</dt>
              <dd className="mt-0.5 font-mono font-semibold text-on-surface">
                {user?.studentId || 'Not submitted'}
              </dd>
            </div>
            <div className="rounded-lg border border-outline bg-background p-3">
              <dt className="text-xs text-secondary-text">Academic Year</dt>
              <dd className="mt-0.5 font-semibold text-on-surface">
                {formatAcademicYear(user?.academicYear)}
              </dd>
            </div>
          </dl>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4 border-t border-outline pt-5" noValidate>
            <h3 className="text-sm font-bold text-on-surface">Update Profile</h3>

            {serverError && (
              <div
                role="alert"
                className="rounded-lg border border-error/25 bg-error-container px-4 py-3 text-sm text-on-error-container"
              >
                {serverError}
              </div>
            )}

            <FormField
              label="Full Name"
              htmlFor="profile-name"
              required
              error={errors.fullName?.message}
            >
              <Input
                id="profile-name"
                icon={User}
                error={Boolean(errors.fullName)}
                {...register('fullName')}
              />
            </FormField>

            <FormField
              label="Department"
              htmlFor="profile-dept"
              error={errors.department?.message}
            >
              <Input
                id="profile-dept"
                icon={Building2}
                placeholder="BSc Computer Science"
                error={Boolean(errors.department)}
                {...register('department')}
              />
            </FormField>

            <Button type="submit" size="sm" isLoading={isSubmitting}>
              Save Profile Changes
            </Button>
          </form>
        </div>
      </div>
    </PageContainer>
  );
}
