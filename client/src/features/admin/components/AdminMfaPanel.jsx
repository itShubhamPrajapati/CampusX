import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { authApi } from '../../auth/authApi.js';

export function AdminMfaPanel() {
  const queryClient = useQueryClient();
  const [enrollment, setEnrollment] = useState(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [busy, setBusy] = useState(false);

  const mfaQuery = useQuery({
    queryKey: ['admin-mfa-status'],
    queryFn: async () => {
      try {
        const res = await authApi.getMfaStatus?.();
        return res ?? null;
      } catch {
        return null;
      }
    },
    retry: false,
  });

  const status = mfaQuery.data?.data;
  if (!status) {
    return null;
  }

  async function handleStartEnroll() {
    setBusy(true);
    try {
      const res = await authApi.startMfaEnrollment();
      setEnrollment(res.data);
      setRecoveryCodes([]);
    } catch (error) {
      toast.error(error?.message || 'Unable to start MFA enrollment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmEnroll(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authApi.confirmMfaEnrollment({ password, code });
      setRecoveryCodes(res.data?.recoveryCodes || []);
      setEnrollment(null);
      setPassword('');
      setCode('');
      await queryClient.invalidateQueries({ queryKey: ['admin-mfa-status'] });
      toast.success('Admin TOTP MFA enabled! Save your recovery codes now.');
    } catch (error) {
      toast.error(error?.message || 'Could not confirm MFA code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await authApi.disableMfa({ password, code });
      setPassword('');
      setCode('');
      setRecoveryCodes([]);
      await queryClient.invalidateQueries({ queryKey: ['admin-mfa-status'] });
      toast.success('Admin TOTP MFA disabled.');
    } catch (error) {
      toast.error(error?.message || 'Could not disable MFA.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 rounded-xl border border-outline bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-on-surface">
            Administrator TOTP Two-Factor Authentication
          </h3>
        </div>
        <Badge variant={status.enabled ? 'success' : 'neutral'}>
          {status.enabled ? 'MFA Enabled' : 'Optional / Not Enrolled'}
        </Badge>
      </div>

      <p className="text-xs leading-relaxed text-secondary-text">
        Protect privileged admin actions with an authenticator app and single-use recovery codes.
      </p>

      {recoveryCodes.length > 0 && (
        <div className="rounded-xl border border-outline-variant bg-background p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-on-surface">
            Single-Use Recovery Codes (Shown Once)
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs text-on-surface sm:grid-cols-4">
            {recoveryCodes.map((rc) => (
              <span key={rc} className="rounded-lg border border-outline bg-surface px-2 py-1.5 text-center">
                {rc}
              </span>
            ))}
          </div>
        </div>
      )}

      {!status.enabled && !enrollment && (
        <Button type="button" size="md" isLoading={busy} onClick={handleStartEnroll}>
          Set Up Authenticator App
        </Button>
      )}

      {!status.enabled && enrollment && (
        <form onSubmit={handleConfirmEnroll} className="space-y-4 border-t border-outline pt-4">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="rounded-xl border border-outline bg-white p-3">
              <QRCodeSVG value={enrollment.otpauthUri} size={136} bgColor="#ffffff" fgColor="#111111" />
            </div>
            <div className="min-w-0 flex-1 space-y-1 text-xs text-on-surface">
              <p className="font-semibold">Manual Key:</p>
              <code className="block break-all rounded-lg border border-outline bg-background px-2.5 py-2 font-mono text-on-surface">
                {enrollment.manualSecret}
              </code>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="password"
              required
              aria-label="Current admin password"
              placeholder="Current admin password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
            <input
              type="text"
              required
              aria-label="6-digit authenticator code"
              placeholder="6-digit authenticator code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="md" isLoading={busy}>
              Confirm &amp; Enable MFA
            </Button>
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setEnrollment(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {status.enabled && (
        <form onSubmit={handleDisable} className="space-y-3 border-t border-outline pt-4">
          <p className="text-xs text-secondary-text">
            Remaining unused recovery codes: <strong className="text-on-surface">{status.remainingRecoveryCodes}</strong>
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="password"
              required
              aria-label="Current password to disable MFA"
              placeholder="Current password to disable MFA"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
            <input
              type="text"
              required
              aria-label="6-digit TOTP or recovery code"
              placeholder="6-digit TOTP or recovery code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <Button type="submit" variant="outline" size="md" isLoading={busy}>
            Disable Admin MFA
          </Button>
        </form>
      )}
    </div>
  );
}
