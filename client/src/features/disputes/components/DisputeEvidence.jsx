import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { disputeApi } from '../disputeApi.js';

function ProtectedEvidenceItem({ disputeId, item, index }) {
  const [objectUrl, setObjectUrl] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = null;

    disputeApi
      .fetchEvidenceBlobUrl(disputeId, item.evidenceId)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setObjectUrl(url);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [disputeId, item.evidenceId]);

  if (error) {
    return (
      <div className="flex h-28 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-100 p-2 text-center text-[11px] text-neutral-500">
        Evidence #{index + 1} unavailable
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div className="flex h-28 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-xs text-neutral-400">
        Loading private photo...
      </div>
    );
  }

  return (
    <a
      href={objectUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group block overflow-hidden rounded-xl border border-neutral-200 bg-white"
    >
      <img
        src={objectUrl}
        alt={`Dispute evidence ${index + 1}`}
        className="h-28 w-full object-cover grayscale transition-transform group-hover:scale-105"
      />
    </a>
  );
}

export function DisputeEvidence({ disputeId, evidence = [] }) {
  if (!evidence || evidence.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
        <Lock className="h-3 w-3" aria-hidden="true" />
        Protected Evidence ({evidence.length})
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {evidence.map((item, idx) => (
          <ProtectedEvidenceItem
            key={item.evidenceId || idx}
            disputeId={disputeId}
            item={item}
            index={idx}
          />
        ))}
      </div>
    </div>
  );
}
