import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  IdCard,
  LogOut,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import Stepper, { Step } from '../components/ui/Stepper.jsx';
import { authApi } from '../features/auth/authApi.js';
import {
  ACADEMIC_YEAR_OPTIONS,
  studentVerificationSchema,
} from '../features/auth/authSchemas.js';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp } from '../utils/formatters.js';

export function VerificationPending() {
  const { user, logout, refreshUser, updateUserState } = useAuth();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState('');

  const statusQuery = useQuery({
    queryKey: ['student-verification-status'],
    queryFn: authApi.getVerificationStatus,
    enabled: user?.role === 'STUDENT',
  });

  const statusData = statusQuery.data?.data;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(studentVerificationSchema),
    defaultValues: {
      studentId: '',
      department: '',
      academicYear: 'SECOND_YEAR',
    },
  });

  useEffect(() => {
    if (statusData) {
      reset({
        studentId: statusData.studentId || '',
        department: statusData.department || '',
        academicYear: statusData.academicYear || 'SECOND_YEAR',
      });
    }
  }, [statusData, reset]);

  async function onSubmitVerification(values) {
    setSubmitError('');
    try {
      const response = await authApi.submitVerification(values);
      if (response?.data?.user) {
        updateUserState(response.data.user);
      }
      await statusQuery.refetch();
      toast.success('Student ID submitted! Awaiting administrator approval.');
    } catch (error) {
      setSubmitError(error.message || 'Unable to submit student verification details.');
    }
  }

  async function handleRefreshStatus() {
    await Promise.all([statusQuery.refetch(), refreshUser()]);
    toast.success('Verification status refreshed.');
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  if (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') {
    return (
      <PageContainer className="py-12">
        <div className="mx-auto max-w-lg rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-card">
          <Badge variant="indigo">Administrator Account</Badge>
          <h1 className="mt-3 font-display text-2xl font-bold text-neutral-900">
            Admin Accounts Skip Student Verification
          </h1>
          <div className="mt-5">
            <Button as={Link} to="/admin" variant="primary">
              Go to Admin Console
            </Button>
          </div>
        </div>
      </PageContainer>
    );
  }

  if (statusQuery.isLoading) {
    return <Spinner fullHeight label="Loading student verification status..." />;
  }

  if (statusQuery.isError) {
    return (
      <PageContainer className="py-12">
        <ErrorState
          title="Could Not Load Verification Status"
          message={statusQuery.error?.message}
          onRetry={() => statusQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const currentStatus = statusData?.verificationStatus || user?.verificationStatus;
  const isEmailVerified = statusData?.isEmailVerified ?? user?.isEmailVerified;
  const isSuspended =
    (statusData?.accountStatus || user?.accountStatus) === 'SUSPENDED';
  const verificationStep = !isEmailVerified
    ? 1
    : currentStatus === 'PENDING_VERIFICATION'
      ? 3
      : currentStatus === 'VERIFIED'
        ? 5
        : 2;

  return (
    <PageContainer className="py-10 sm:py-14">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-xl border border-outline bg-surface p-6 shadow-card sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge
                variant={
                  isSuspended
                    ? 'error'
                    : !isEmailVerified
                      ? 'warning'
                      : currentStatus === 'VERIFIED'
                        ? 'success'
                        : currentStatus === 'REJECTED'
                          ? 'error'
                          : 'warning'
                }
              >
                {isSuspended
                  ? 'Account Suspended'
                  : !isEmailVerified
                    ? 'Email Verification Required'
                    : currentStatus.replace(/_/g, ' ')}
              </Badge>
              <h1 className="mt-2 font-display text-2xl font-bold text-neutral-900">
                Student Verification Status
              </h1>
              <p className="mt-1 text-sm text-neutral-600">
                Signed in as <span className="font-semibold text-neutral-900">{user?.email}</span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleRefreshStatus}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Refresh
              </Button>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Logout
              </Button>
            </div>
          </div>

          {!isSuspended && (
            <div className="mt-5">
              <Stepper
                step={verificationStep}
                showFooter={false}
                disableStepIndicators
                frame={false}
                width="100%"
                radius={14}
                theme="light"
                aria-label="Student verification progress"
              >
                <Step title="College Email" />
                <Step title="Student ID" />
                <Step title="Admin Review" />
                <Step title="Verified" />
              </Stepper>
            </div>
          )}

          <p className="mt-4 rounded-xl border border-outline bg-background p-3.5 text-sm text-on-surface">
            {statusData?.instructions}
          </p>

          {/* Variation 1: Account Suspended */}
          {isSuspended && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-primary/40 bg-secondary-container p-4 text-sm text-on-secondary-container">
              <Ban className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-semibold">Account Suspended</p>
                <p className="mt-1">
                  Your account has been suspended by an administrator. Marketplace and verification
                  actions are disabled.
                </p>
              </div>
            </div>
          )}

          {/* Variation 2: Email Verification Required */}
          {!isSuspended && !isEmailVerified && (
            <div className="mt-6 rounded-xl border border-outline-variant bg-warning-container p-5">
              <div className="flex items-start gap-3">
                <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <h2 className="font-semibold text-on-surface">
                    Step 1: Verify Your College Email First
                  </h2>
                  <p className="mt-1 text-sm text-secondary-text">
                    Before submitting your Student ID, confirm your email with the 6-digit OTP.
                  </p>
                  <Button
                    as={Link}
                    to="/verify-email"
                    state={{ email: user?.email }}
                    size="sm"
                    className="mt-4"
                  >
                    Enter Email OTP
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Variation 3: Pending Approval */}
          {!isSuspended && isEmailVerified && currentStatus === 'PENDING_VERIFICATION' && (
            <div className="mt-6 rounded-xl border border-outline-variant bg-warning-container p-5">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <div className="w-full">
                  <h2 className="font-semibold text-on-surface">
                    Waiting for Administrator Approval
                  </h2>
                  <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-secondary-text">Student ID</dt>
                      <dd className="font-mono font-semibold text-on-surface">{statusData?.studentId}</dd>
                    </div>
                    <div>
                      <dt className="text-secondary-text">Department</dt>
                      <dd className="font-semibold text-on-surface">{statusData?.department}</dd>
                    </div>
                    <div>
                      <dt className="text-secondary-text">Academic Year</dt>
                      <dd className="font-semibold text-on-surface">
                        {formatAcademicYear(statusData?.academicYear)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-secondary-text">Submitted At (IST)</dt>
                      <dd className="font-semibold tabular-nums text-on-surface">
                        {formatISTTimestamp(statusData?.submittedAt)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          )}

          {/* Variation 4: Verified */}
          {!isSuspended && isEmailVerified && currentStatus === 'VERIFIED' && (
            <div className="mt-6 rounded-xl border border-outline bg-success-container p-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <h2 className="font-semibold text-on-surface">
                    Your Student Account Is Verified!
                  </h2>
                  <p className="mt-1 text-sm text-secondary-text">
                    Approved on {formatISTTimestamp(statusData?.reviewedAt)}. You can now access the
                    verified student dashboard.
                  </p>
                  <Button as={Link} to="/dashboard" size="sm" className="mt-4">
                    Open Student Dashboard
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Variation 5: Not Submitted OR Rejected (Form / Resubmission) */}
          {!isSuspended &&
            isEmailVerified &&
            (currentStatus === 'NOT_SUBMITTED' || currentStatus === 'REJECTED') && (
              <div className="mt-6 space-y-4">
                {currentStatus === 'REJECTED' && (
                  <div className="flex items-start gap-3 rounded-xl border border-primary/40 bg-secondary-container p-4 text-sm text-on-secondary-container">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Previous Submission Rejected</p>
                      <p className="mt-1">
                        {statusData?.rejectionReason || 'Please review your student details and resubmit.'}
                      </p>
                    </div>
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-primary/40 bg-secondary-container px-4 py-3 text-sm text-on-secondary-container"
                  >
                    {submitError}
                  </div>
                )}

                <form
                  onSubmit={handleSubmit(onSubmitVerification)}
                  className="space-y-4 rounded-xl border border-outline bg-surface p-5"
                  noValidate
                >
                  <h2 className="font-display text-lg font-bold text-on-surface">
                    {currentStatus === 'REJECTED'
                      ? 'Resubmit Student ID Verification'
                      : 'Submit Student ID Verification'}
                  </h2>

                  <FormField
                    label="College Student ID"
                    htmlFor="ver-student-id"
                    required
                    helperText="Example: CS-2026-001 (unique within your college)"
                    error={errors.studentId?.message}
                  >
                    <Input
                      id="ver-student-id"
                      icon={IdCard}
                      placeholder="CS-2026-001"
                      error={Boolean(errors.studentId)}
                      {...register('studentId')}
                    />
                  </FormField>

                  <FormField
                    label="Department"
                    htmlFor="ver-department"
                    required
                    error={errors.department?.message}
                  >
                    <Input
                      id="ver-department"
                      icon={Building2}
                      placeholder="BSc Computer Science"
                      error={Boolean(errors.department)}
                      {...register('department')}
                    />
                  </FormField>

                  <FormField
                    label="Academic Year"
                    htmlFor="ver-academic-year"
                    required
                    error={errors.academicYear?.message}
                  >
                    <select
                      id="ver-academic-year"
                      className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100"
                      {...register('academicYear')}
                    >
                      {ACADEMIC_YEAR_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <Button type="submit" className="w-full" isLoading={isSubmitting}>
                    {currentStatus === 'REJECTED'
                      ? 'Resubmit for Approval'
                      : 'Submit Verification Details'}
                  </Button>
                </form>
              </div>
            )}
        </div>
      </div>
    </PageContainer>
  );
}
