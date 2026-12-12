import { useMemo, useState } from 'react';
import { Package } from 'lucide-react';
import DepthCarousel from '../../../components/ui/DepthCarousel.jsx';
import GlassSurface from '../../../components/ui/GlassSurface.jsx';
import { resolveMediaUrl } from '../../../utils/formatters.js';

export function RentalImageGallery({ images = [], title = 'Rental item' }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = activeIndex < images.length ? activeIndex : 0;

  const carouselItems = useMemo(
    () =>
      (images || []).map((img, idx) => ({
        image: resolveMediaUrl(img.url),
        alt: img.alt || `${title} image ${idx + 1}`,
      })),
    [images, title]
  );

  if (!images || images.length === 0) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-xl border border-outline bg-surface/80 text-outline-variant backdrop-blur-md">
        <Package className="h-12 w-12" aria-hidden="true" />
        <p className="mt-2 text-xs font-medium text-secondary-text">No product photos uploaded yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <GlassSurface
        width="100%"
        height="auto"
        borderRadius={16}
        refraction={false}
        backgroundOpacity={0.78}
        saturation={0}
        redOffset={0}
        greenOffset={0}
        blueOffset={0}
        className="border border-outline bg-[radial-gradient(#d4d4d4_1px,transparent_1px)] shadow-card [background-size:16px_16px] [&_.glass-surface__content]:!block [&_.glass-surface__content]:!p-0"
      >
        <div className="relative h-[340px] w-full sm:h-[400px]">
          <DepthCarousel
            items={carouselItems}
            activeIndex={safeIndex}
            onChange={(idx) => setActiveIndex(idx)}
            cardWidth={340}
            cardHeight={310}
            radius={14}
            tint="#000000"
            depth={190}
            spread={74}
            tilt={18}
            tiltDirection="right"
            perspective={1300}
            visibleCards={Math.min(4, carouselItems.length)}
            falloff={0.22}
            blur={4}
            loop={carouselItems.length > 1}
            showControls={carouselItems.length > 1}
            showIndicators={carouselItems.length > 1}
            className="cx-depth-monochrome"
          />
          <span className="pointer-events-none absolute right-3 top-3 z-[3001] rounded-full border border-outline bg-surface/85 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-on-surface backdrop-blur-md">
            {safeIndex + 1} / {images.length}
          </span>
        </div>
      </GlassSurface>

      {images.length > 1 && (
        <div className="grid grid-cols-5 gap-2.5">
          {images.map((img, idx) => (
            <button
              key={img.id || img.publicId || idx}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`aspect-square overflow-hidden rounded-lg border-2 bg-surface/80 backdrop-blur-sm transition-all ${
                idx === safeIndex
                  ? 'border-primary ring-2 ring-primary/20'
                  : 'border-outline opacity-70 hover:opacity-100'
              }`}
              aria-label={`View image ${idx + 1}`}
            >
              <img
                src={resolveMediaUrl(img.url)}
                alt={img.alt || `${title} thumbnail ${idx + 1}`}
                className="h-full w-full object-cover grayscale"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
