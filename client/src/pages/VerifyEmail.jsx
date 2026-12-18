import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Mail, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthSplitShell } from '../components/auth/AuthSplitShell.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { formatFirebaseAuthError, isFirebaseClientConfigured } from '../config/firebase.js';
import { useAuth } from '../hooks/useAuth.js';

export function VerifyEmail() {
  const {
    user,
    isAuthenticated,
    pendingLinkRegistration,
    resendVerificationEmail,
    refreshFirebaseVerification,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const targetEmail = location.state?.email || user?.email || '';
  const isLinkPending = Boolean(location.state?.linkPendingVerification || pendingLinkRegistration);
  const linkErrorFlag = searchParams.get('error') === 'expired' || searchParams.get('mode') === 'expired';
  const initialVerificationSent = Boolean(
    location.state?.verificationEmailSent === true && targetEmail && !linkErrorFlag
  );

  const [cooldownSeconds, setCooldownSeconds] = useState(initialVerificationSent ? 60 : 0);
  const [resending, setResending] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [serverError, setServerError] = useState(
    linkErrorFlag
      ? 'This email verification link has expired or is no longer valid. Request a fresh verification link below.'
      : ''
  );
  const [verificationSentBanner, setVerificationSentBanner] = useState(initialVerificationSent);
  const [verifiedConfirmed, setVerifiedConfirmed] = useState(Boolean(user?.isEmailVerified));

  useEffect(() => {
    if (user?.isEmailVerified) {
      setVerifiedConfirmed(true);
    }
  }, [user?.isEmailVerified]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  async function handleResendLink() {
    setServerError('');
    setResending(true);
    try {
      const result = await resendVerificationEmail?.();
      if (!result?.sent) {
        throw formatFirebaseAuthError({ code: 'auth/firebase-not-configured' });
      }
      setCooldownSeconds(60);
      setVerificationSentBanner(true);
      toast.success('Verification link sent. Please check your college email inbox.');
    } catch (error) {
      setVerificationSentBanner(false);
      if (error?.code === 'auth/too-many-requests') {
        setCooldownSeconds(60);
      }
      setServerError(
        formatFirebaseAuthError(
          error,
          'Unable to resend verification email. Sign in again with your college email to send a fresh link.'
        ).message
      );
    } finally {
      setResending(false);
    }
  }

  async function handleRefreshStatus() {
    setServerError('');
    setCheckingStatus(true);
    try {
      if (!isFirebaseClientConfigured()) {
        setServerError('Firebase authentication is not configured in this browser environment.');
        return;
      }

      const result = await refreshFirebaseVerification?.();
      if (result?.verified) {
        setVerifiedConfirmed(true);
        toast.success('College email verified! Continue to Student ID verification.');
      } else {
        setVerifiedConfirmed(false);
        setServerError(
          'Your email is still unverified. Click the verification link sent to your college inbox, then check status again.'
        );
      }
    } catch (error) {
      setServerError(
        error?.message || 'Unable to check verification status right now. Please sign in and retry.'
      );
    } finally {
      setCheckingStatus(false);
    }
  }

  function handleContinue() {
    if (!verifiedConfirmed) return;
    if (isAuthenticated || user?.isEmailVerified) {
      navigate('/verification-pending', { replace: true });
    } else {
      navigate('/login', { replace: true, state: { email: targetEmail } });
    }
  }

  const onboardingSteps = [
    { title: 'Account Details', description: 'College email, full name & password', completed: true },
    {
      title: 'Email Verification Link',
      description: 'Open the verification link in your college inbox',
      active: true,
    },
    { title: 'Student ID Approval', description: 'Department, year & campus review' },
  ];

  return (
    <AuthSplitShell
      asideTitle="Student Onboarding"
      asideSubtitle="Confirm your institutional email inbox using the verification link sent by Firebase Authentication."
      steps={onboardingSteps}
    >
      <div className="cx-glass mx-auto max-w-md rounded-2xl p-6 shadow-elevated sm:p-8">
        <Badge variant="indigo">Step 2: Email Verification</Badge>
        <h1 className="mt-3 font-headline text-2xl font-bold text-on-surface">
          Verify Your College Email
        </h1>
        <p className="mt-1.5 text-sm text-secondary-text">
          Check your college email inbox and open the Firebase verification link to continue.
        </p>

        {verificationSentBanner && !verifiedConfirmed && (
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-outline bg-background px-4 py-3 text-xs text-on-surface">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Verification email sent</p>
              <p className="text-secondary-text">
                {targetEmail
                  ? `We sent a secure verification link to ${targetEmail}.`
                  : 'Open the verification link sent to your college email address.'}
              </p>
              {isLinkPending && (
                <p className="text-secondary-text">
                  Once verified, refreshing status below will safely link your existing CampusX
                  student profile.
                </p>
              )}
            </div>
          </div>
        )}

        {verifiedConfirmed && (
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-success/25 bg-success-container px-4 py-3 text-sm font-medium text-on-success-container">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">College email verified!</p>
              <p className="mt-0.5 text-xs">
                Server-side verification confirmed. Continue to submit your Student ID details.
              </p>
            </div>
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-error/25 bg-error-container px-4 py-3 text-sm text-on-error-container"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="mt-6 space-y-3">
          {!verifiedConfirmed ? (
            <>
              <Button
                type="button"
                className="w-full"
                onClick={handleRefreshStatus}
                isLoading={checkingStatus}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Refresh Verification Status
              </Button>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleResendLink}
                disabled={cooldownSeconds > 0 || resending}
                isLoading={resending}
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                {cooldownSeconds > 0
                  ? `Resend Verification Link (${cooldownSeconds}s)`
                  : 'Resend Verification Link'}
              </Button>
            </>
          ) : (
            <Button type="button" className="w-full" onClick={handleContinue}>
              Continue to Student Verification
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        <p className="mt-5 border-t border-outline pt-4 text-center text-xs text-secondary-text">
          Opened the link on another device or expired session?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Sign in to continue
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  );
}
