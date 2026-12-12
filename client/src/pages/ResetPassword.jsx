import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthSplitShell } from '../components/auth/AuthSplitShell.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import GlassSurface from '../components/ui/GlassSurface.jsx';
import { Input } from '../components/ui/Input.jsx';
import { authApi } from '../features/auth/authApi.js';
import { resetPasswordSchema } from '../features/auth/authSchemas.js';

export function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const tokenFromUrl = searchParams.get('token') || '';
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: tokenFromUrl,
      password: '',
      confirmPassword: '',
    },
  });

  async function onSubmit(values) {
    setServerError('');
    try {
      await authApi.resetPassword(values);
      toast.success('Password updated! Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (error) {
      setServerError(error.message || 'Unable to reset password. Your link may have expired.');
    }
  }

  return (
    <AuthSplitShell
      asideTitle="Set a New Password"
      asideSubtitle="Updating your password invalidates all existing browser refresh sessions across CampusX."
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
          <Badge variant="indigo">Set New Password</Badge>
        <h1 className="mt-3 font-headline text-2xl font-bold text-on-surface">
          Reset Your Password
        </h1>
        <p className="mt-1.5 text-sm text-secondary-text">
          Choose a strong new password. All existing login sessions will be signed out.
        </p>

        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-error/25 bg-error-container px-4 py-3 text-sm text-on-error-container"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          {!tokenFromUrl && (
            <FormField
              label="Reset Token"
              htmlFor="reset-token"
              required
              error={errors.token?.message}
            >
              <Input
                id="reset-token"
                icon={KeyRound}
                placeholder="Paste reset token from email link"
                error={Boolean(errors.token)}
                {...register('token')}
              />
            </FormField>
          )}

          <FormField
            label="New Password"
            htmlFor="reset-password"
            required
            helperText="Minimum 10 characters with letters and numbers"
            error={errors.password?.message}
          >
            <div className="relative">
              <Input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                icon={Lock}
                placeholder="Enter new password"
                className="pr-10"
                error={Boolean(errors.password)}
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </FormField>

          <FormField
            label="Confirm New Password"
            htmlFor="reset-confirm"
            required
            error={errors.confirmPassword?.message}
          >
            <Input
              id="reset-confirm"
              type={showPassword ? 'text' : 'password'}
              icon={Lock}
              placeholder="Re-enter new password"
              error={Boolean(errors.confirmPassword)}
              {...register('confirmPassword')}
            />
          </FormField>

          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            Reset Password
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-secondary-text">
          Need a new link?{' '}
          <Link to="/forgot-password" className="font-semibold text-primary hover:underline">
            Request password reset
          </Link>
        </p>
        </div>
      </GlassSurface>
    </AuthSplitShell>
  );
}
