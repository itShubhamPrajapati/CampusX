import { useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from './Button.jsx';

export function DownloadButton({
  onDownload,
  label = 'Download PDF',
  variant = 'outline',
  size = 'sm',
  className = '',
  disabled = false,
  successMessage = 'Download started.',
}) {
  const [downloading, setDownloading] = useState(false);

  async function handleClick() {
    if (downloading || disabled) return;
    setDownloading(true);
    try {
      const result = await onDownload();
      toast.success(result?.filename ? `Downloaded ${result.filename}` : successMessage);
    } catch (err) {
      toast.error(err?.message || 'Unable to download document.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      isLoading={downloading}
      disabled={disabled || downloading}
      onClick={handleClick}
      className={className}
    >
      {!downloading && <Download className="h-4 w-4 shrink-0" aria-hidden="true" />}
      {label}
    </Button>
  );
}
