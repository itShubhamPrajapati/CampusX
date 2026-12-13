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
    <div className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-neutral-900" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-neutral-900">
            Administrator TOTP Two-Factor Authentication
          </h3>
        </div>
        <Badge variant={status.enabled ? 'success' : 'neutral'}>
          {status.enabled ? 'MFA Enabled' : 'Optional / Not Enrolled'}
        </Badge>
      </div>

      <p className="text-xs text-neutral-600">
        Protect privileged admin actions with an authenticator app and single-use recovery codes.
      </p>

      {recoveryCodes.length > 0 && (
        <div className="rounded-xl border border-neutral-300 bg-neutral-50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-neutral-900">
            Single-Use Recovery Codes (Shown Once)
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs text-neutral-900 sm:grid-cols-4">
            {recoveryCodes.map((rc) => (
              <span key={rc} className="rounded border border-neutral-300 bg-white px-2 py-1 text-center">
                {rc}
              </span>
            ))}
          </div>
        </div>
      )}

      {!status.enabled && !enrollment && (
        <Button type="button" size="sm" isLoading={busy} onClick={handleStartEnroll}>
          Set Up Authenticator App
        </Button>
      )}

      {!status.enabled && enrollment && (
        <form onSubmit={handleConfirmEnroll} className="space-y-4 border-t border-neutral-100 pt-4">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="rounded-xl border border-neutral-300 bg-white p-3">
              <QRCodeSVG value={enrollment.otpauthUri} size={136} bgColor="#ffffff" fgColor="#111111" />
            </div>
            <div className="space-y-1 text-xs text-neutral-700">
              <p className="font-semibold text-neutral-900">Manual Key:</p>
              <code className="block rounded border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 font-mono text-neutral-900">
                {enrollment.manualSecret}
              </code>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="password"
              required
              placeholder="Current admin password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
            <input
              type="text"
              required
              placeholder="6-digit authenticator code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" isLoading={busy}>
              Confirm &amp; Enable MFA
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEnrollment(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {status.enabled && (
        <form onSubmit={handleDisable} className="space-y-3 border-t border-neutral-100 pt-4">
          <p className="text-xs text-neutral-600">
            Remaining unused recovery codes: <strong>{status.remainingRecoveryCodes}</strong>
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="password"
              required
              placeholder="Current password to disable MFA"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
            <input
              type="text"
              required
              placeholder="6-digit TOTP or recovery code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
          </div>
          <Button type="submit" variant="outline" size="sm" isLoading={busy}>
            Disable Admin MFA
          </Button>
        </form>
      )}
    </div>
  );
}
