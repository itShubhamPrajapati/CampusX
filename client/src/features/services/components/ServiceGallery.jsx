import { useState } from 'react';
import { Briefcase } from 'lucide-react';
import { resolveMediaUrl } from '../../../utils/formatters.js';

export function ServiceGallery({ thumbnailUrl, galleryImages = [], title = 'Service showcase' }) {
  const images =
    galleryImages.length > 0
      ? galleryImages
      : thumbnailUrl
        ? [{ id: 'thumb', url: thumbnailUrl, alt: title }]
        : [];
  const [selectedIdx, setSelectedIdx] = useState(0);
  const current = images[selectedIdx] || images[0] || null;

  return (
    <div className="space-y-3">
      <div className="aspect-[16/10] overflow-hidden rounded-xl border border-outline bg-background">
        {current?.url ? (
          <img
            src={resolveMediaUrl(current.url)}
            alt={current.alt || title}
            className="h-full w-full object-cover grayscale"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-outline-variant">
            <Briefcase className="h-12 w-12" aria-hidden="true" />
          </div>
        )}
      </div>

      {images.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {images.map((img, idx) => (
            <button
              key={img.id || idx}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={[
                'aspect-[16/10] overflow-hidden rounded-lg border-2 transition-all',
                idx === selectedIdx
                  ? 'border-primary ring-2 ring-primary/20'
                  : 'border-outline opacity-70 hover:opacity-100',
              ].join(' ')}
            >
              <img
                src={resolveMediaUrl(img.url)}
                alt={img.alt || `${title} ${idx + 1}`}
                className="h-full w-full object-cover grayscale"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
