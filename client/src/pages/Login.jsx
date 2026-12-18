import { useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2, Lock, Mail, RefreshCw, ShieldCheck, WifiOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthSplitShell } from '../components/auth/AuthSplitShell.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { loginSchema } from '../features/auth/authSchemas.js';
import { getPostAuthRoute } from '../features/auth/authUtils.js';
import { useAuth } from '../hooks/useAuth.js';
import { useBackendReadiness } from '../hooks/useBackendReadiness.js';

function isInfrastructureError(error) {
  const status = error?.status ?? 0;
  return status === 0 || status === 408 || status === 502 || status === 503 || status === 504;
}

export function Login() {
  const { login, verifyMfaLogin } = useAuth();
  const {
    hasProvider: hasReadinessProvider,
    isReady: isBackendReady,
    isChecking: isBackendChecking,
    isWaking: isBackendWaking,
    isUnavailable: isBackendUnavailable,
    retryReadiness,
  } = useBackendReadiness();
  const navigate = useNavigate();
  const location = useLocation();
  const submittingRef = useRef(false);
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaSubmitting, setMfaSubmitting] = useState(false);

  const backendPending = hasReadinessProvider && !isBackendReady;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: location.state?.email || '',
      password: '',
    },
  });

  async function onSubmit(values) {
    if (submittingRef.current || backendPending) {
      return;
    }
    submittingRef.current = true;
    setServerError('');
    try {
      const response = await login(values);
      if (response?.data?.mfaRequired && response?.data?.mfaChallengeToken) {
        setMfaChallengeToken(response.data.mfaChallengeToken);
        setMfaCode('');
        return;
      }
      if (response?.data?.linkPendingVerification) {
        toast('Please verify your college email link to complete account linking.');
        navigate('/verify-email', {
          replace: true,
          state: {
            email: response?.data?.user?.email || values.email.trim().toLowerCase(),
            linkPendingVerification: true,
          },
        });
        return;
      }
      const loggedInUser = response?.data?.user;
      toast.success(`Welcome back, ${loggedInUser?.fullName || 'Student'}!`);

      if (loggedInUser && !loggedInUser.isEmailVerified && loggedInUser.role === 'STUDENT') {
        navigate('/verify-email', {
          replace: true,
          state: { email: loggedInUser.email },
        });
        return;
      }

      const target = getPostAuthRoute(loggedInUser);
      navigate(target, { replace: true });
    } catch (error) {
      if (isInfrastructureError(error)) {
        if (hasReadinessProvider) {
          retryReadiness();
        }
        setServerError(
          'CampusX backend is waking up or temporarily unreachable. Please wait until services show ready and try once.'
        );
      } else {
        setServerError(error.message || 'Unable to sign in. Please check your credentials.');
      }
    } finally {
      submittingRef.current = false;
    }
  }

  async function onSubmitMfa(event) {
    event.preventDefault();
    if (!mfaChallengeToken || !mfaCode.trim()) {
      setServerError('Enter a 6-digit authenticator code or single-use recovery code.');
      return;
    }
    setServerError('');
    setMfaSubmitting(true);
    try {
      const response = await verifyMfaLogin({
        mfaChallengeToken,
        code: mfaCode.trim(),
      });
      const loggedInUser = response?.data?.user;
      toast.success(`Welcome back, ${loggedInUser?.fullName || 'Administrator'}!`);
      navigate(getPostAuthRoute(loggedInUser), { replace: true });
    } catch (error) {
      setServerError(error.message || 'Invalid authenticator or recovery code.');
    } finally {
      setMfaSubmitting(false);
    }
  }

  return (
    <AuthSplitShell
      asideTitle="Your verified college marketplace."
      asideSubtitle="Sign in with your college credentials to rent academic gear, manage bookings, and offer student micro-services."
      footerNote="© 2026 CampusX • Protected campus access"
    >
      <div className="cx-glass mx-auto max-w-md rounded-2xl p-6 shadow-elevated sm:p-8">
          <Badge variant="indigo">CampusX Account Access</Badge>
        <h1 className="mt-3 font-headline text-2xl font-bold text-on-surface">
          Sign in to CampusX
        </h1>
        <p className="mt-1.5 text-sm text-secondary-text">
          Use your college email and password to access your verification status and dashboard.
        </p>

        {backendPending && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline bg-background px-3.5 py-2.5 text-xs text-on-surface"
          >
            <div className="flex min-w-0 items-center gap-2">
              {isBackendUnavailable ? (
                <WifiOff className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              ) : (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
              )}
              <span>
                {isBackendUnavailable
                  ? 'Backend is still starting or unreachable.'
                  : isBackendChecking || isBackendWaking
                    ? 'Waking up CampusX backend... Sign-in will enable automatically once ready.'
                    : 'Connecting to CampusX services...'}
              </span>
            </div>
            {isBackendUnavailable && (
              <Button type="button" size="sm" variant="outline" onClick={() => retryReadiness()}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry Connection
              </Button>
            )}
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

        {mfaChallengeToken ? (
          <form onSubmit={onSubmitMfa} className="mt-6 space-y-4" noValidate>
            <FormField
              label="Authenticator or Recovery Code"
              htmlFor="login-mfa-code"
              required
              hint="Enter the 6-digit TOTP code from your authenticator app or a single-use XXXX-XXXX recovery code."
            >
              <Input
                id="login-mfa-code"
                type="text"
                icon={ShieldCheck}
                placeholder="123456 or ABCD-1234"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                autoComplete="one-time-code"
              />
            </FormField>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMfaChallengeToken('');
                  setMfaCode('');
                  setServerError('');
                }}
              >
                Back
              </Button>
              <Button type="submit" className="flex-1" isLoading={mfaSubmitting}>
                Verify &amp; Sign In
              </Button>
            </div>
          </form>
        ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <FormField
            label="College Email"
            htmlFor="login-email"
            required
            error={errors.email?.message}
          >
            <Input
              id="login-email"
              type="email"
              icon={Mail}
              placeholder="student@college-domain.ac.in"
              error={Boolean(errors.email)}
              {...register('email')}
            />
          </FormField>

          <FormField
            label="Password"
            htmlFor="login-password"
            required
            error={errors.password?.message}
          >
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                icon={Lock}
                placeholder="Enter your password"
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

          <div className="flex items-center justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            className="w-full"
            isLoading={isSubmitting || (hasReadinessProvider && (isBackendChecking || isBackendWaking))}
            disabled={backendPending}
          >
            {isBackendUnavailable
              ? 'Backend Unavailable — Retry Above'
              : hasReadinessProvider && (isBackendChecking || isBackendWaking)
                ? 'Waking CampusX Backend...'
                : 'Sign In'}
          </Button>
        </form>
        )}

        <p className="mt-6 text-center text-sm text-secondary-text">
          New to CampusX?{' '}
          <Link to="/register" className="font-semibold text-primary hover:underline">
            Register student account
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  );
}
