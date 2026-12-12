import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Mail, RefreshCw } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthSplitShell } from '../components/auth/AuthSplitShell.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import GlassSurface from '../components/ui/GlassSurface.jsx';
import { Input } from '../components/ui/Input.jsx';
import { authApi } from '../features/auth/authApi.js';
import { verifyEmailSchema } from '../features/auth/authSchemas.js';
import { useAuth } from '../hooks/useAuth.js';

export function VerifyEmail() {
  const { user, isAuthenticated, verifyEmail } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const prefilledEmail = location.state?.email || user?.email || '';
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [cooldownSeconds, setCooldownSeconds] = useState(60);
  const [resending, setResending] = useState(false);
  const [serverError, setServerError] = useState('');
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const digitRefs = useRef([]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: {
      email: prefilledEmail,
      otp: '',
    },
  });

  const currentEmail = watch('email');

  useEffect(() => {
    if (prefilledEmail) {
      setValue('email', prefilledEmail);
    }
  }, [prefilledEmail, setValue]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  function syncOtpDigits(nextDigits) {
    setDigits(nextDigits);
    setValue('otp', nextDigits.join(''), { shouldValidate: true });
  }

  function handleDigitChange(index, rawValue) {
    const cleaned = rawValue.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      syncOtpDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split('');
      const next = Array.from({ length: 6 }, (_, i) => pasted[i] || '');
      syncOtpDigits(next);
      const focusIdx = Math.min(pasted.length, 5);
      digitRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    syncOtpDigits(next);
    if (index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitKeyDown(index, event) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      digitRefs.current[index - 1]?.focus();
    }
  }

  async function onSubmit(values) {
    setServerError('');
    try {
      await verifyEmail(values);
      setVerifiedSuccess(true);
      toast.success('Email verified! Complete your student ID verification next.');
      setTimeout(() => {
        if (isAuthenticated) {
          navigate('/verification-pending', { replace: true });
        } else {
          navigate('/login', { replace: true, state: { email: values.email } });
        }
      }, 900);
    } catch (error) {
      setServerError(error.message || 'Verification failed. Check your OTP and try again.');
    }
  }

  async function handleResend() {
    if (!currentEmail) {
      setServerError('Enter your registered email address first.');
      return;
    }
    setServerError('');
    setResending(true);
    try {
      await authApi.resendVerification({ email: currentEmail });
      setCooldownSeconds(60);
      toast.success('Verification code sent. Check your inbox (or dev server console).');
    } catch (error) {
      const retryAfter = error.errors?.retryAfterSeconds;
      if (retryAfter) {
        setCooldownSeconds(retryAfter);
      }
      setServerError(error.message || 'Unable to resend verification code.');
    } finally {
      setResending(false);
    }
  }

  const onboardingSteps = [
    { title: 'Account Details', description: 'College email, full name & password', completed: true },
    { title: 'Email OTP Verification', description: '6-digit code sent to your college inbox', active: true },
    { title: 'Student ID Approval', description: 'Department, year & campus review' },
  ];

  return (
    <AuthSplitShell
      asideTitle="Student Onboarding"
      asideSubtitle="Confirm your institutional email inbox using your 6-digit single-use verification OTP."
      steps={onboardingSteps}
    >
      <GlassSurface
        width="100%"
        height="auto"
        borderRadius={16}
        refraction={false}
        backgroundOpacity={0.82}
        saturation={0}
        redOffset={0}
        greenOffset={0}
        blueOffset={0}
        className="mx-auto max-w-md border border-outline shadow-card [&_.glass-surface__content]:!block [&_.glass-surface__content]:!p-0"
      >
        <div className="p-6 sm:p-8">
          <Badge variant="indigo">Step 2: Email Verification</Badge>
        <h1 className="mt-3 font-headline text-2xl font-bold text-on-surface">
          Verify Your College Email
        </h1>
        <p className="mt-1.5 text-sm text-secondary-text">
          Enter the 6-digit code sent to your college email. Codes expire after 5 minutes.
        </p>

        {verifiedSuccess && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-success/25 bg-success-container px-4 py-3 text-sm font-medium text-on-success-container">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Email verified successfully! Redirecting...</span>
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

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-5" noValidate>
          <FormField
            label="College Email"
            htmlFor="verify-email-input"
            required
            error={errors.email?.message}
          >
            <Input
              id="verify-email-input"
              type="email"
              icon={Mail}
              placeholder="student@college-domain.ac.in"
              error={Boolean(errors.email)}
              {...register('email')}
            />
          </FormField>

          <FormField
            label="6-Digit Verification OTP"
            required
            error={errors.otp?.message}
          >
            <input type="hidden" {...register('otp')} />
            <div className="grid grid-cols-6 gap-2">
              {digits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    digitRefs.current[index] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleDigitChange(index, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(index, e)}
                  aria-label={`OTP digit ${index + 1}`}
                  className="h-12 w-full rounded-lg border border-outline bg-background text-center font-mono text-lg font-bold text-on-surface focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              ))}
            </div>
          </FormField>

          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            Verify Email Code
          </Button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-neutral-100 pt-4 text-xs">
          <span className="text-neutral-500">Didn&apos;t receive the code?</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResend}
            disabled={cooldownSeconds > 0 || resending}
            isLoading={resending}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {cooldownSeconds > 0 ? `Resend in ${cooldownSeconds}s` : 'Resend OTP'}
          </Button>
        </div>

        <p className="mt-4 text-center text-xs text-secondary-text">
          Already verified?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Sign in to submit Student ID
          </Link>
        </p>
        </div>
      </GlassSurface>
    </AuthSplitShell>
  );
}
