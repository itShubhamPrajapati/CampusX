import { useEffect, useId, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import { ManualHandoverCode } from './ManualHandoverCode.jsx';

export function QRScanner({
  title = 'Scan Handover QR Code',
  description = 'Use your device camera to scan the QR code or enter the manual fallback token below.',
  buttonLabel = 'Confirm Handover',
  isSubmitting = false,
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
          await onDetectedCode(decodedText);
        },
        () => {}
      );
    } catch (err) {
      await stopScanner();
      setCameraError(
        err?.message ||
          'Camera unavailable or permission denied. Use the manual fallback handover code below.'
      );
    }
  }

  return (
    <div className="space-y-5 rounded-xl border border-outline bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold text-on-surface">{title}</h3>
          <p className="text-xs text-secondary-text">{description}</p>
        </div>
        {!scanning ? (
          <Button type="button" variant="outline" size="sm" onClick={startCameraScan}>
            <Camera className="h-4 w-4" aria-hidden="true" />
            Start Camera Scan
          </Button>
        ) : (
          <Button type="button" variant="danger" size="sm" onClick={stopScanner}>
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
            ? 'mx-auto max-w-xs overflow-hidden rounded-xl border border-neutral-200 bg-neutral-900'
            : 'hidden'
        }
      />

      <div className="border-t border-neutral-100 pt-4">
        <ManualHandoverCode
          buttonLabel={buttonLabel}
          isSubmitting={isSubmitting}
          onSubmitCode={onDetectedCode}
        />
      </div>
    </div>
  );
}
