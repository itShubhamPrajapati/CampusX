import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, QrCode, RefreshCw } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { Button } from '../../../components/ui/Button.jsx';
import { formatISTTimestamp } from '../../../utils/formatters.js';

function formatCountdown(expiresAt) {
  if (!expiresAt) return '';
  const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function ReturnQRCode({
  issuedData,
  activeTokenMeta = null,
  isGenerating,
  onGenerate,
}) {
  const [, setTick] = useState(0);
  const [copied, setCopied] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);

  const manualExpiresAt =
    issuedData?.token?.manualCodeExpiresAt || issuedData?.token?.expiresAt || null;
  const qrExpiresAt = issuedData?.token?.expiresAt || null;

  useEffect(() => {
    if (!qrExpiresAt && !manualExpiresAt) return undefined;
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [qrExpiresAt, manualExpiresAt]);

  async function handleCopy(text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Manual return code copied.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Clipboard copy unavailable; copy the code text manually.');
    }
  }

  const hasExistingActiveToken = Boolean(issuedData || activeTokenMeta?.status === 'ACTIVE');

  function handleGenerateClick() {
    if (isGenerating) return;
    if (hasExistingActiveToken) {
      setConfirmRegenerate(true);
      return;
    }
    onGenerate();
  }

  async function handleConfirmedRegenerate() {
    if (isGenerating) return;
    setConfirmRegenerate(false);
    await onGenerate();
  }

  const manualExpired =
    manualExpiresAt ? new Date(manualExpiresAt).getTime() <= Date.now() : false;

  return (
    <div className="min-w-0 space-y-4 rounded-xl border border-outline bg-surface p-4 shadow-card sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-bold text-on-surface sm:text-lg">
            Renter Return QR Code
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-secondary-text">
            Generate a single-use return QR code and present it to the owner when returning the item. Confirming return triggers deposit release in the CampusX Virtual Deposit Ledger.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          isLoading={isGenerating}
          disabled={isGenerating}
          onClick={handleGenerateClick}
          className="w-full sm:w-auto"
        >
          {hasExistingActiveToken ? (
            <>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Regenerate Return QR
            </>
          ) : (
            <>
              <QrCode className="h-4 w-4" aria-hidden="true" />
              Generate Return QR
            </>
          )}
        </Button>
      </div>

      {confirmRegenerate && (
        <div
          role="alertdialog"
          aria-label="Confirm return code regeneration"
          className="space-y-3 rounded-xl border border-outline-variant bg-secondary-container p-4 text-xs"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-bold text-on-surface">
                Replace existing return QR &amp; manual code?
              </p>
              <p className="leading-relaxed text-secondary-text">
                Generating a new return code will immediately invalidate your previous active QR and manual code.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={isGenerating}
              disabled={isGenerating}
              onClick={handleConfirmedRegenerate}
            >
              Confirm Regenerate
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isGenerating}
              onClick={() => setConfirmRegenerate(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {!issuedData && activeTokenMeta?.status === 'ACTIVE' && (
        <div className="rounded-xl border border-outline bg-background p-4 text-xs text-secondary-text">
          <p className="font-semibold text-on-surface">
            An active return token (****{activeTokenMeta.tokenHint}) is currently valid until{' '}
            <span className="tabular-nums">{formatISTTimestamp(activeTokenMeta.expiresAt)}</span> IST.
          </p>
          <p className="mt-1">
            For security, plaintext QR/manual codes are never stored after generation. Click{' '}
            <strong>Regenerate Return QR</strong> above if you need a new code to show the owner.
          </p>
        </div>
      )}

      {issuedData && (
        <div className="grid gap-4 rounded-xl border border-outline bg-background p-4 sm:gap-5 sm:p-5 md:grid-cols-[216px_1fr]">
          <div className="mx-auto flex w-full max-w-[216px] flex-col items-center justify-center rounded-xl border border-neutral-300 bg-white p-3.5 sm:p-4">
            <QRCodeSVG
              value={issuedData.qrPayload}
              size={176}
              includeMargin
              className="h-auto w-full max-w-[176px]"
            />
            <span className="mt-1.5 text-[11px] font-semibold tabular-nums text-neutral-700">
              QR valid: {formatCountdown(qrExpiresAt)}
            </span>
          </div>

          <div className="min-w-0 space-y-3 text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-on-surface">
                Manual code expires in:{' '}
                <span className="font-mono tabular-nums">
                  {manualExpired ? 'Expired' : formatCountdown(manualExpiresAt)}
                </span>
              </p>
              <p className="tabular-nums text-secondary-text">
                Valid until (IST): {formatISTTimestamp(manualExpiresAt)}
              </p>
              <p className="tabular-nums text-[11px] text-secondary-text">
                QR expires (IST): {formatISTTimestamp(qrExpiresAt)}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-outline bg-surface p-3.5">
              <p className="font-semibold text-on-surface">Manual Fallback Return Code</p>
              <p className="mt-1.5 break-all rounded-lg border border-outline bg-background px-3 py-2.5 text-center font-mono text-lg font-extrabold tracking-[0.16em] text-on-surface sm:text-xl">
                {issuedData.manualCode}
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-secondary-text">
                Show this code to the item owner if QR scanning fails. Single-use only (max 5 incorrect tries).
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2.5 w-full sm:w-auto"
                onClick={() => handleCopy(issuedData.manualCode)}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Code
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
