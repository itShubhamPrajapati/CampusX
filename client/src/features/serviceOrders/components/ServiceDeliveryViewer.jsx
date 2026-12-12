import { useState } from 'react';
import { Download, FileCheck2, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../../../components/ui/Button.jsx';
import { formatISTTimestamp } from '../../../utils/formatters.js';
import { serviceOrderApi } from '../serviceOrderApi.js';

export function PrivateOrderFileButton({ orderId, file }) {
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);
    try {
      const blob = await serviceOrderApi.downloadOrderFileBlob(orderId, file.fileId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.originalName || 'deliverable';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(error?.message || 'Unable to download private file.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <Lock className="h-3.5 w-3.5 shrink-0 text-brand-700" aria-hidden="true" />
        <span className="truncate font-semibold text-neutral-800">{file.originalName}</span>
        <span className="text-neutral-400">
          ({Math.max(1, Math.round((file.sizeBytes || 0) / 1024))} KB)
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        isLoading={downloading}
        onClick={handleDownload}
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Download
      </Button>
    </div>
  );
}

export function ServiceDeliveryViewer({ orderId, deliveryHistory = [] }) {
  if (!deliveryHistory || deliveryHistory.length === 0) {
    return (
      <p className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-500">
        No deliverables have been submitted yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {deliveryHistory.map((entry) => (
        <div
          key={entry.id || entry.submissionNumber}
          className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50/40 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-neutral-900">
              <FileCheck2 className="h-4 w-4 text-neutral-700" aria-hidden="true" />
              Delivery Version #{entry.submissionNumber}
            </div>
            <span className="text-xs text-neutral-500">{formatISTTimestamp(entry.submittedAt)}</span>
          </div>

          <p className="whitespace-pre-line text-sm text-neutral-700">{entry.message}</p>

          <div className="space-y-2">
            {(entry.files || []).map((file) => (
              <PrivateOrderFileButton key={file.fileId} orderId={orderId} file={file} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
