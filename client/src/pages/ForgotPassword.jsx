import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { AuthSplitShell } from '../components/auth/AuthSplitShell.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import {
  firebaseSendPasswordReset,
  isFirebaseClientConfigured,
} from '../config/firebase.js';
import { authApi } from '../features/auth/authApi.js';
import { forgotPasswordSchema } from '../features/auth/authSchemas.js';

export function ForgotPassword() {
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  async function onSubmit(values) {
    setServerError('');
    const normalizedEmail = values.email.trim().toLowerCase();
    try {
      await authApi.forgotPassword({ email: normalizedEmail });
      if (isFirebaseClientConfigured()) {
        try {
          await firebaseSendPasswordReset(normalizedEmail);
        } catch (fbErr) {
          const fbCode = fbErr?.code || '';
          if (fbCode === 'auth/too-many-requests') {
            setServerError('Too many reset requests. Please wait a few minutes before retrying.');
            return;
          }
          if (fbCode === 'auth/network-request-failed') {
            setServerError('Network error while contacting authentication service. Please try again.');
            return;
          }
          // Ignore auth/user-not-found to uphold email enumeration protection & preserve legacy Admin path
        }
      }
      setSubmitted(true);
    } catch (error) {
      setServerError(error.message || 'Unable to process password reset request.');
    }
  }

  return (
    <AuthSplitShell
      asideTitle="Account Recovery"
      asideSubtitle="Reset access securely with a single-use campus recovery link that automatically invalidates old sessions."
    >
      <div className="cx-glass mx-auto max-w-md rounded-2xl p-6 shadow-elevated sm:p-8">
          <Badge variant="indigo">Account Recovery</Badge>
        <h1 className="mt-3 font-headline text-2xl font-bold text-on-surface">
          Forgot Password
        </h1>
        <p className="mt-1.5 text-sm text-secondary-text">
          Enter your registered college email to receive a single-use password reset link valid for
          15 minutes.
        </p>

        {submitted ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-success/25 bg-success-container p-4 text-sm text-on-success-container">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p>
                If an account exists for this email, password reset instructions have been sent.
              </p>
            </div>
            <Button as={Link} to="/login" variant="outline" className="w-full">
              Return to Sign In
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            {serverError && (
              <div
                role="alert"
                className="rounded-lg border border-error/25 bg-error-container px-4 py-3 text-sm text-on-error-container"
              >
                {serverError}
              </div>
            )}

            <FormField
              label="Registered College Email"
              htmlFor="forgot-email"
              required
              error={errors.email?.message}
            >
              <Input
                id="forgot-email"
                type="email"
                icon={Mail}
                placeholder="student@college-domain.ac.in"
                error={Boolean(errors.email)}
                {...register('email')}
              />
            </FormField>

            <Button type="submit" className="w-full" isLoading={isSubmitting}>
              Send Reset Link
            </Button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-secondary-text">
          Remembered your password?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Back to Login
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  );
}
