import { useEffect, useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from './Button.jsx';

async function writeClipboardText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!ok) throw new Error('Clipboard unavailable.');
}

export function CopyTextButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied',
  size = 'sm',
  variant = 'outline',
  className = '',
  toastMessage = 'Copied to clipboard.',
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!value) return;
    try {
      await writeClipboardText(String(value));
      setCopied(true);
      toast.success(toastMessage);
    } catch {
      toast.error('Unable to copy automatically. Please copy manually.');
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleCopy}
      className={className}
      aria-label={copied ? copiedLabel : label}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      {copied ? copiedLabel : label}
    </Button>
  );
}

export function ShareProductButton({
  title,
  path,
  text = 'Check out this listing on CampusX',
  size = 'sm',
  variant = 'outline',
  className = '',
}) {
  const [shared, setShared] = useState(false);

  useEffect(() => {
    if (!shared) return undefined;
    const timer = window.setTimeout(() => setShared(false), 2000);
    return () => window.clearTimeout(timer);
  }, [shared]);

  async function handleShare() {
    const shareUrl =
      typeof window !== 'undefined' && path
        ? `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`
        : path || '';

    if (!shareUrl) return;

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title, text, url: shareUrl });
        setShared(true);
        return;
      }
      await writeClipboardText(shareUrl);
      setShared(true);
      toast.success('Product link copied to clipboard.');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      try {
        await writeClipboardText(shareUrl);
        setShared(true);
        toast.success('Product link copied to clipboard.');
      } catch {
        toast.error('Unable to share link right now.');
      }
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleShare}
      className={className}
    >
      {shared ? (
        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      {shared ? 'Link Ready' : 'Share'}
    </Button>
  );
}
