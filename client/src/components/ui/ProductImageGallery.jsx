import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Maximize2, Package } from 'lucide-react';
import { resolveMediaUrl } from '../../utils/formatters.js';
import { ImageLightbox } from './ImageLightbox.jsx';

export function ProductImageGallery({ images = [], title = 'Product image', resetKey = '' }) {
  const safeImages = useMemo(() => (Array.isArray(images) ? images : []), [images]);
  const imagesSignature = useMemo(
    () => `${resetKey}::${safeImages.map((img) => img?.id || img?.publicId || img?.url || '').join('|')}`,
    [resetKey, safeImages]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [loadedMap, setLoadedMap] = useState({});
  const [failedMap, setFailedMap] = useState({});
  const swipeStartRef = useRef(null);

  useEffect(() => {
    setActiveIndex(0);
    setLightboxOpen(false);
    setLoadedMap({});
    setFailedMap({});
  }, [imagesSignature]);

  const safeIndex =
    safeImages.length > 0 ? Math.min(Math.max(activeIndex, 0), safeImages.length - 1) : 0;
  const activeImage = safeImages[safeIndex];
  const activeSrc = activeImage ? resolveMediaUrl(activeImage.url) : '';
  const hasMultiple = safeImages.length > 1;

  const goToSlide = useCallback(
    (nextIdx) => {
      if (!hasMultiple) return;
      const wrapped = ((nextIdx % safeImages.length) + safeImages.length) % safeImages.length;
      setActiveIndex(wrapped);
    },
    [hasMultiple, safeImages.length]
  );

  const handlePrev = useCallback(
    (event) => {
      event?.stopPropagation();
      goToSlide(safeIndex - 1);
    },
    [goToSlide, safeIndex]
  );

  const handleNext = useCallback(
    (event) => {
      event?.stopPropagation();
      goToSlide(safeIndex + 1);
    },
    [goToSlide, safeIndex]
  );

  const openLightbox = useCallback((idx = safeIndex) => {
    setActiveIndex(idx);
    setLightboxOpen(true);
  }, [safeIndex]);

  function handleTouchStart(event) {
    if (!hasMultiple || event.touches.length !== 1) {
      swipeStartRef.current = null;
      return;
    }
    swipeStartRef.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
    };
  }

  function handleTouchEnd(event) {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || !hasMultiple || event.changedTouches.length !== 1) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) goToSlide(safeIndex + 1);
      else goToSlide(safeIndex - 1);
    }
  }

  if (safeImages.length === 0) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl border border-outline bg-surface text-outline-variant shadow-card">
        <Package className="h-12 w-12" aria-hidden="true" />
        <p className="mt-2 text-xs font-medium text-secondary-text">No product photos uploaded yet</p>
      </div>
    );
  }

  const isFailed = Boolean(failedMap[activeSrc] || !activeSrc);
  const isLoaded = Boolean(loadedMap[activeSrc]);

  return (
    <div className="min-w-0 space-y-3">
      <div
        className="group relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-outline bg-surface shadow-card sm:max-h-[480px]"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <button
          type="button"
          onClick={() => openLightbox(safeIndex)}
          aria-label={`Inspect ${title} photo ${safeIndex + 1} full screen`}
          className="flex h-full w-full cursor-zoom-in items-center justify-center bg-surface p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:p-5"
        >
          {isFailed ? (
            <div className="flex flex-col items-center justify-center px-4 text-center">
              <ImageOff className="h-10 w-10 text-secondary-text" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-on-surface">Image failed to load</p>
              <p className="mt-0.5 text-[11px] text-secondary-text">
                Original listing photo could not be displayed.
              </p>
            </div>
          ) : (
            <>
              {!isLoaded && (
                <div
                  aria-hidden="true"
                  className="cx-shimmer pointer-events-none absolute inset-4 rounded-xl"
                />
              )}
              <img
                src={activeSrc}
                alt={activeImage?.alt || `${title} image ${safeIndex + 1}`}
                loading="eager"
                decoding="async"
                onLoad={() => setLoadedMap((prev) => ({ ...prev, [activeSrc]: true }))}
                onError={() => setFailedMap((prev) => ({ ...prev, [activeSrc]: true }))}
                className={[
                  'h-full w-full object-contain object-center opacity-100 transition-opacity duration-200 motion-reduce:transition-none',
                  isLoaded ? 'opacity-100' : 'opacity-0',
                ].join(' ')}
                style={{ filter: 'none', mixBlendMode: 'normal' }}
              />
            </>
          )}
        </button>

        {/* Image Count Pill */}
        <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full border border-outline bg-surface/90 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-on-surface backdrop-blur-md">
          {safeIndex + 1} / {safeImages.length}
        </span>

        {/* Explicit Expand Button */}
        <button
          type="button"
          onClick={() => openLightbox(safeIndex)}
          aria-label="Open full-screen image viewer"
          className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-outline bg-surface/90 text-on-surface shadow-card backdrop-blur-md transition-all hover:bg-primary hover:text-on-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Prev / Next Controls */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous slide"
              className="absolute left-2.5 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-outline bg-surface/90 text-on-surface shadow-card backdrop-blur-md transition-all hover:bg-primary hover:text-on-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:left-3"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next slide"
              className="absolute right-2.5 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-outline bg-surface/90 text-on-surface shadow-card backdrop-blur-md transition-all hover:bg-primary hover:text-on-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:right-3"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnail Strip */}
      {hasMultiple && (
        <div className="flex gap-2.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0">
          {safeImages.map((img, idx) => {
            const thumbSrc = resolveMediaUrl(img.url);
            const thumbFailed = Boolean(failedMap[thumbSrc]);
            const thumbLoaded = Boolean(loadedMap[thumbSrc]);
            const isActive = idx === safeIndex;

            return (
              <button
                key={img.id || img.publicId || thumbSrc || idx}
                type="button"
                onClick={() => openLightbox(idx)}
                aria-label={`View image ${idx + 1}`}
                aria-current={isActive ? 'true' : undefined}
                className={[
                  'relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 bg-surface p-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:aspect-square sm:h-auto sm:w-full',
                  isActive
                    ? 'border-primary ring-2 ring-primary/20'
                    : 'border-outline opacity-85 hover:border-primary/45 hover:opacity-100',
                ].join(' ')}
              >
                {thumbFailed ? (
                  <ImageOff className="h-4 w-4 text-secondary-text" aria-hidden="true" />
                ) : (
                  <>
                    {!thumbLoaded && (
                      <span
                        aria-hidden="true"
                        className="cx-shimmer pointer-events-none absolute inset-1 rounded-lg"
                      />
                    )}
                    <img
                      src={thumbSrc}
                      alt={img.alt || `${title} thumbnail ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      onLoad={() => setLoadedMap((prev) => ({ ...prev, [thumbSrc]: true }))}
                      onError={() => setFailedMap((prev) => ({ ...prev, [thumbSrc]: true }))}
                      className="h-full w-full object-contain object-center opacity-100"
                      style={{ filter: 'none', mixBlendMode: 'normal' }}
                    />
                  </>
                )}
              </button>
            );
          })}
        </div>
      )}

      <ImageLightbox
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        images={safeImages}
        activeIndex={safeIndex}
        onIndexChange={setActiveIndex}
        title={title}
      />
    </div>
  );
}
