import { useEffect, useState } from 'react';
import { Copy, QrCode, RefreshCw } from 'lucide-react';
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

export function ReturnQRCode({ issuedData, isGenerating, onGenerate }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!issuedData?.token?.expiresAt) return undefined;
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [issuedData?.token?.expiresAt]);

  async function handleCopy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Manual return code copied.');
    } catch {
      toast.error('Clipboard copy unavailable; copy the code text manually.');
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-outline bg-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold text-on-surface">
            Renter Return QR Code
          </h3>
          <p className="text-xs text-secondary-text">
            Generate a single-use return QR code and present it to the owner when handing the item
            back. Confirming return triggers automatic deposit refund in the ledger.
          </p>
        </div>
        <Button type="button" variant="primary" size="sm" isLoading={isGenerating} onClick={onGenerate}>
          {issuedData ? (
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

      {issuedData && (
        <div className="grid gap-5 rounded-xl border border-info/25 bg-info-container/50 p-5 md:grid-cols-[220px_1fr]">
          <div className="flex flex-col items-center justify-center rounded-xl border border-neutral-300 bg-white p-4 shadow-none">
            <QRCodeSVG value={issuedData.qrPayload} size={180} includeMargin />
          </div>

          <div className="space-y-3 text-xs">
            <p className="font-semibold text-on-info-container">
              Expires in:{' '}
              <span className="font-mono tabular-nums">
                {formatCountdown(issuedData.token?.expiresAt)}
              </span>
            </p>
            <p className="tabular-nums text-secondary-text">
              Valid until (IST): {formatISTTimestamp(issuedData.token?.expiresAt)}
            </p>

            <div className="rounded-xl border border-outline bg-surface p-3.5">
              <p className="font-semibold text-on-surface">Manual Fallback Return Code</p>
              <p className="mt-1 break-all font-mono text-[11px] text-secondary-text">
                {issuedData.manualCode}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => handleCopy(issuedData.manualCode)}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Manual Code
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
