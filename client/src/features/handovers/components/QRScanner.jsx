import { useEffect, useId, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import { ManualHandoverCode } from './ManualHandoverCode.jsx';

export function QRScanner({
  title = 'Scan Handover QR Code',
  description = 'Use your device camera to scan the QR code or enter the short manual fallback code below.',
  manualLabel = 'Enter Manual Code',
  manualPlaceholder = 'XXXXX-XXXXX',
  buttonLabel = 'Confirm Handover',
  confirmActionLabel = 'Yes, Confirm Handover',
  isSubmitting = false,
  serverError = '',
  confirmationSummary = null,
  onClearServerError,
  onDetectedCode,
}) {
  const rawId = useId();
  const containerId = `campusx-qr-reader-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const scannerRef = useRef(null);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');

  async function stopScanner() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
      } catch {
        // Ignore stop errors if scanner never fully started
      }
      try {
        scannerRef.current.clear();
      } catch {
        // Ignore clear errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  async function startCameraScan() {
    setCameraError('');
    onClearServerError?.();
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const instance = new Html5Qrcode(containerId);
      scannerRef.current = instance;
      setScanning(true);

      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await stopScanner();
          try {
            await onDetectedCode(decodedText);
          } catch {
            // Error handled by caller state
          }
        },
        () => {}
      );
    } catch (err) {
      await stopScanner();
      setCameraError(
        err?.message ||
          'Camera unavailable or permission denied. Enter the short manual verification code below.'
      );
    }
  }

  return (
    <div className="min-w-0 space-y-5 rounded-xl border border-outline bg-surface p-4 shadow-card sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-bold text-on-surface sm:text-lg">{title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-secondary-text">{description}</p>
        </div>
        {!scanning ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={startCameraScan}
            disabled={isSubmitting}
            className="w-full sm:w-auto"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            Start Camera Scan
          </Button>
        ) : (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={stopScanner}
            className="w-full sm:w-auto"
          >
            <CameraOff className="h-4 w-4" aria-hidden="true" />
            Stop Camera
          </Button>
        )}
      </div>

      {cameraError && (
        <div className="rounded-lg border border-outline-variant bg-secondary-container p-3 text-xs text-on-surface">
          {cameraError}
        </div>
      )}

      <div
        id={containerId}
        className={
          scanning
            ? 'mx-auto max-w-xs overflow-hidden rounded-xl border border-outline bg-secondary'
            : 'hidden'
        }
      />

      <div className="border-t border-outline pt-4">
        <ManualHandoverCode
          label={manualLabel}
          placeholder={manualPlaceholder}
          buttonLabel={buttonLabel}
          confirmActionLabel={confirmActionLabel}
          isSubmitting={isSubmitting}
          serverError={serverError}
          confirmationSummary={confirmationSummary}
          onClearServerError={onClearServerError}
          onSubmitCode={onDetectedCode}
        />
      </div>
    </div>
  );
}
