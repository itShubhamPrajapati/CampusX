import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { AuthSplitShell } from '../components/auth/AuthSplitShell.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import StarBorder from '../components/ui/StarBorder.jsx';
import { authApi } from '../features/auth/authApi.js';
import { registerSchema } from '../features/auth/authSchemas.js';
import { useCurrentPrivacyNoticeQuery } from '../features/privacy/privacyHooks.js';
import { useAuth } from '../hooks/useAuth.js';

export function Register() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');

  const collegesQuery = useQuery({
    queryKey: ['public-colleges'],
    queryFn: authApi.getPublicColleges,
    retry: false,
  });
  const noticeQuery = useCurrentPrivacyNoticeQuery();
  const currentNoticeVersion = noticeQuery.data?.data?.notice?.version || '1.0.0';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      termsAccepted: false,
      coreNoticeAccepted: false,
      declaredAdult: false,
      optionalPublicProfile: false,
      optionalPlatformUpdates: false,
    },
  });

  async function onSubmit(values) {
    setServerError('');
    try {
      const response = await registerAccount({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        confirmPassword: values.confirmPassword,
        termsAccepted: values.termsAccepted,
        coreNoticeAccepted: values.coreNoticeAccepted,
        noticeVersion: currentNoticeVersion,
        declaredAdult: values.declaredAdult,
        optionalConsents: {
          publicReputationProfile: Boolean(values.optionalPublicProfile),
          platformUpdatesEmail: Boolean(values.optionalPlatformUpdates),
        },
      });
      const emailSent = Boolean(response?.data?.verificationEmailSent);
      toast.success(
        emailSent
          ? 'Account created! Open the verification link sent to your college email.'
          : 'Account created! Request a verification link on the next screen.'
      );
      navigate('/verify-email', {
        state: {
          email:
            response?.data?.user?.email || values.email.trim().toLowerCase(),
          manualCollegeVerification: Boolean(response?.data?.manualCollegeVerification),
          linkPendingVerification: Boolean(response?.data?.linkPendingVerification),
          verificationEmailSent: emailSent,
        },
      });
    } catch (error) {
      setServerError(error.message || 'Unable to register account. Please review your details.');
    }
  }

  const activeColleges = collegesQuery.data?.data?.colleges || [];
  const manualAllowed = collegesQuery.data?.data?.allowManualCollegeVerification;

  const onboardingSteps = [
    { title: 'Account Details', description: 'College email, full name & password', active: true },
    { title: 'Email Verification Link', description: 'Verify via link sent to your college inbox' },
    { title: 'Student ID Approval', description: 'Department, year & campus review' },
  ];

  return (
    <AuthSplitShell
      asideTitle="Student Onboarding"
      asideSubtitle="Complete three quick steps to verify your campus membership."
      steps={onboardingSteps}
      footerNote="Protected student verification • Never shared publicly"
    >
      <div className="mb-4 flex items-center justify-between rounded-lg border border-outline bg-surface/80 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <span className="text-xs font-semibold text-primary">Step 1 of 3: Account Details</span>
        <Link to="/login" className="text-xs font-semibold text-secondary-text hover:text-on-surface">
          Sign in
        </Link>
      </div>
      <div className="cx-glass rounded-2xl p-6 shadow-elevated sm:p-8">
          <Badge variant="indigo">Student Registration</Badge>
        <h1 className="mt-3 font-headline text-2xl font-bold text-on-surface">
          Create Your CampusX Account
        </h1>
        <p className="mt-1.5 text-sm text-secondary-text">
          One verified student account enables renting, lending, buying, and offering micro-services.
        </p>

        {activeColleges.length > 0 && (
          <div className="mt-4 rounded-lg border border-primary/20 bg-primary-container p-3 text-xs text-on-primary-container">
            <p className="font-semibold">Approved College Domains:</p>
            <p className="mt-0.5">
              {activeColleges
                .map((c) => `${c.name} (${c.emailDomains.join(', ')})`)
                .join(' • ')}
            </p>
          </div>
        )}

        {activeColleges.length === 0 && manualAllowed && (
          <div className="mt-4 rounded-lg border border-outline bg-background p-3 text-xs text-secondary-text">
            Manual college verification is enabled—you will verify your college email link and then
            submit your Student ID for administrator approval.
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-error/25 bg-error-container px-4 py-3 text-sm text-on-error-container"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <FormField
            label="Full Name"
            htmlFor="reg-name"
            required
            error={errors.fullName?.message}
          >
            <Input
              id="reg-name"
              icon={User}
              placeholder="e.g. Priya Nair"
              error={Boolean(errors.fullName)}
              {...register('fullName')}
            />
          </FormField>

          <FormField
            label="College Email"
            htmlFor="reg-email"
            required
            helperText="Supports approved institutional Indian domains (e.g. .ac.in, .edu.in)."
            error={errors.email?.message}
          >
            <Input
              id="reg-email"
              type="email"
              icon={Mail}
              placeholder="student@college-domain.ac.in"
              error={Boolean(errors.email)}
              {...register('email')}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Password"
              htmlFor="reg-password"
              required
              helperText="10+ chars with letters & numbers"
              error={errors.password?.message}
            >
              <div className="relative">
                <Input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  icon={Lock}
                  placeholder="Min 10 chars"
                  className="pr-10"
                  error={Boolean(errors.password)}
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-secondary-text transition-colors hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </FormField>

            <FormField
              label="Confirm Password"
              htmlFor="reg-confirm"
              required
              error={errors.confirmPassword?.message}
            >
              <Input
                id="reg-confirm"
                type={showPassword ? 'text' : 'password'}
                icon={Lock}
                placeholder="Re-enter password"
                error={Boolean(errors.confirmPassword)}
                {...register('confirmPassword')}
              />
            </FormField>
          </div>

          <div className="space-y-3 rounded-xl border border-outline bg-background p-3.5 text-xs text-neutral-600">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-on-surface">
                Standalone DPDP Privacy Notice (v{currentNoticeVersion})
              </p>
              <Link to="/privacy" className="font-semibold text-primary underline">
                Read Full Notice
              </Link>
            </div>
            <p className="leading-relaxed">
              CampusX uses Firebase Authentication for student email/password credentials and email
              verification links, and collects your full name, college email, and (after email
              verification) student roll ID &amp; academic details to verify campus eligibility and
              support rentals, service orders, virtual deposits, and safety moderation.
            </p>

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-outline text-primary focus:ring-primary/20"
                {...register('coreNoticeAccepted')}
              />
              <span>
                I consent to processing my account &amp; verification personal data per the{' '}
                <Link to="/privacy" className="font-semibold text-primary underline">
                  Privacy Notice (v{currentNoticeVersion})
                </Link>{' '}
                (withdrawable anytime via Privacy Center).
              </span>
            </label>
            {errors.coreNoticeAccepted?.message && (
              <p className="text-xs font-medium text-neutral-600" role="alert">
                {errors.coreNoticeAccepted.message}
              </p>
            )}

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-outline text-primary focus:ring-primary/20"
                {...register('declaredAdult')}
              />
              <span>
                I confirm I am 18 years of age or older (under-18 onboarding is disabled pending
                DPDP Section 9 parental consent verification).
              </span>
            </label>
            {errors.declaredAdult?.message && (
              <p className="text-xs font-medium text-neutral-600" role="alert">
                {errors.declaredAdult.message}
              </p>
            )}

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-outline text-primary focus:ring-primary/20"
                {...register('termsAccepted')}
              />
              <span>
                I acknowledge this is an academic peer marketplace using simulated payments and that
                my student account requires administrator approval before marketplace access.
              </span>
            </label>
            {errors.termsAccepted?.message && (
              <p className="text-xs font-medium text-neutral-600" role="alert">
                {errors.termsAccepted.message}
              </p>
            )}

            <div className="space-y-2 border-t border-outline pt-2.5">
              <p className="font-semibold text-on-surface">
                Optional Consents (Unchecked by default — not required to register)
              </p>
              <label className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-outline text-primary focus:ring-primary/20"
                  {...register('optionalPublicProfile')}
                />
                <span>
                  Allow displaying my public Skills Showcase bio &amp; portfolio to same-college
                  students.
                </span>
              </label>
              <label className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-outline text-primary focus:ring-primary/20"
                  {...register('optionalPlatformUpdates')}
                />
                <span>
                  Receive optional non-transactional CampusX product update emails.
                </span>
              </label>
            </div>
          </div>

          <StarBorder
            type="submit"
            disabled={isSubmitting}
            theme="dark"
            color="#ffffff"
            trailColor="#a3a3a3"
            backgroundColor="#000000"
            textColor="#ffffff"
            borderColor="rgba(255, 255, 255, 0.22)"
            radius={10}
            duration={4}
            glow={0.45}
            hover="lap"
            className="w-full text-sm font-semibold shadow-card"
            style={{ padding: '0.75rem 1.5rem' }}
          >
            {isSubmitting ? 'Creating Student Account...' : 'Create Student Account'}
          </StarBorder>
        </form>

        <p className="mt-6 text-center text-sm text-secondary-text">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  );
}
