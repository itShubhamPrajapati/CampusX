import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveMediaUrl } from '../../utils/formatters.js';

const ZOOM_STEPS = [1, 1.5, 2, 2.5, 3];

export function ImageLightbox({
  isOpen,
  onClose,
  images = [],
  activeIndex = 0,
  onIndexChange,
  title = 'Product image',
}) {
  const safeIndex =
    images.length > 0 ? Math.min(Math.max(activeIndex, 0), images.length - 1) : 0;
  const activeImage = images[safeIndex];
  const activeSrc = activeImage ? resolveMediaUrl(activeImage.url) : '';

  const [zoomIndex, setZoomIndex] = useState(0);
  const [loadedMap, setLoadedMap] = useState({});
  const [failedMap, setFailedMap] = useState({});

  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const swipeStartRef = useRef(null);

  const zoom = ZOOM_STEPS[zoomIndex] || 1;
  const hasMultiple = images.length > 1;

  const goToIndex = useCallback(
    (nextIdx) => {
      if (!hasMultiple) return;
      const wrapped = ((nextIdx % images.length) + images.length) % images.length;
      setZoomIndex(0);
      onIndexChange?.(wrapped);
    },
    [hasMultiple, images.length, onIndexChange]
  );

  const handlePrev = useCallback(() => goToIndex(safeIndex - 1), [goToIndex, safeIndex]);
  const handleNext = useCallback(() => goToIndex(safeIndex + 1), [goToIndex, safeIndex]);
  const handleZoomIn = useCallback(
    () => setZoomIndex((idx) => Math.min(ZOOM_STEPS.length - 1, idx + 1)),
    []
  );
  const handleZoomOut = useCallback(() => setZoomIndex((idx) => Math.max(0, idx - 1)), []);
  const handleResetZoom = useCallback(() => setZoomIndex(0), []);

  // Reset zoom whenever lightbox opens/closes or active image changes
  useEffect(() => {
    setZoomIndex(0);
  }, [isOpen, safeIndex]);

  // Body scroll lock, focus restoration, and keyboard navigation
  useEffect(() => {
    if (!isOpen) return undefined;

    const previouslyFocused = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 0);

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose?.();
        return;
      }
      if (event.key === 'ArrowLeft' && hasMultiple) {
        event.preventDefault();
        handlePrev();
        return;
      }
      if (event.key === 'ArrowRight' && hasMultiple) {
        event.preventDefault();
        handleNext();
        return;
      }
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        handleZoomIn();
        return;
      }
      if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        handleZoomOut();
        return;
      }
      if (event.key === '0') {
        event.preventDefault();
        handleResetZoom();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [isOpen, onClose, hasMultiple, handlePrev, handleNext, handleZoomIn, handleZoomOut, handleResetZoom]);

  if (!isOpen || images.length === 0) return null;

  const isFailed = Boolean(failedMap[activeSrc] || !activeSrc);
  const isLoaded = Boolean(loadedMap[activeSrc]);

  function handleTouchStart(event) {
    if (zoom > 1 || !hasMultiple || event.touches.length !== 1) {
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
    if (!start || zoom > 1 || !hasMultiple || event.changedTouches.length !== 1) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) handleNext();
      else handlePrev();
    }
  }

  const content = (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${title} image viewer`}
      className="fixed inset-0 z-[100] flex flex-col bg-black/95 text-white backdrop-blur-sm motion-safe:animate-fade-in"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      {/* Top Toolbar */}
      <div className="flex shrink-0 items-center justify-between gap-2 pb-2 sm:px-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex shrink-0 items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tabular-nums text-white">
            {safeIndex + 1} / {images.length}
          </span>
          <p className="hidden truncate text-sm font-medium text-white/85 sm:block">{title}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 p-1">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomIndex <= 0}
              aria-label="Zoom out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-35"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <span
              className="min-w-[3.25rem] text-center text-xs font-semibold tabular-nums text-white"
              aria-live="polite"
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomIndex >= ZOOM_STEPS.length - 1}
              aria-label="Zoom in"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-35"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              disabled={zoomIndex === 0}
              aria-label="Reset zoom"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-35"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close image viewer"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white transition-colors hover:bg-white hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Viewport Stage */}
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose?.();
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {hasMultiple && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              handlePrev();
            }}
            aria-label="Previous image"
            className="absolute left-2 top-1/2 z-20 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/70 text-white backdrop-blur-md transition-all hover:bg-white hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:left-4"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        )}

        <div
          className="flex h-full w-full items-center justify-center overflow-auto p-2 sm:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget) onClose?.();
          }}
        >
          {isFailed ? (
            <div
              onClick={(event) => event.stopPropagation()}
              className="flex max-w-sm flex-col items-center justify-center rounded-2xl border border-white/15 bg-white/5 px-6 py-10 text-center"
            >
              <ImageOff className="h-10 w-10 text-white/60" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-white">Unable to load this image</p>
              <p className="mt-1 text-xs text-white/65">
                The original photo could not be fetched. Try another gallery thumbnail or close the viewer.
              </p>
            </div>
          ) : (
            <div
              className="relative flex max-h-full max-w-full items-center justify-center"
              onClick={(event) => event.stopPropagation()}
              onDoubleClick={() => setZoomIndex((idx) => (idx === 0 ? 2 : 0))}
            >
              {!isLoaded && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 min-h-[160px] min-w-[200px] animate-pulse rounded-xl bg-white/10"
                />
              )}
              <img
                src={activeSrc}
                alt={activeImage?.alt || `${title} image ${safeIndex + 1}`}
                draggable={false}
                onLoad={() => setLoadedMap((prev) => ({ ...prev, [activeSrc]: true }))}
                onError={() => setFailedMap((prev) => ({ ...prev, [activeSrc]: true }))}
                className={[
                  'max-h-[72vh] max-w-[92vw] select-none rounded-lg object-contain object-center opacity-100 transition-transform duration-200 motion-reduce:transition-none sm:max-h-[76vh] sm:max-w-[84vw]',
                  zoom > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in',
                ].join(' ')}
                style={{
                  filter: 'none',
                  mixBlendMode: 'normal',
                  transform: `scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
              />
            </div>
          )}
        </div>

        {hasMultiple && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              handleNext();
            }}
            aria-label="Next image"
            className="absolute right-2 top-1/2 z-20 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/70 text-white backdrop-blur-md transition-all hover:bg-white hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:right-4"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnail Strip */}
      {hasMultiple && (
        <div
          className="flex shrink-0 items-center justify-center gap-2 overflow-x-auto pt-3"
          onClick={(event) => event.stopPropagation()}
        >
          {images.map((img, idx) => {
            const thumbSrc = resolveMediaUrl(img.url);
            const thumbFailed = Boolean(failedMap[thumbSrc]);
            const isActive = idx === safeIndex;
            return (
              <button
                key={img.id || img.publicId || thumbSrc || idx}
                type="button"
                onClick={() => goToIndex(idx)}
                aria-label={`View image ${idx + 1} in viewer`}
                aria-current={isActive ? 'true' : undefined}
                className={[
                  'flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 bg-white/10 p-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-16 sm:w-16',
                  isActive
                    ? 'border-white opacity-100'
                    : 'border-white/20 opacity-60 hover:opacity-100',
                ].join(' ')}
              >
                {thumbFailed ? (
                  <ImageOff className="h-4 w-4 text-white/60" aria-hidden="true" />
                ) : (
                  <img
                    src={thumbSrc}
                    alt={img.alt || `${title} thumbnail ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailedMap((prev) => ({ ...prev, [thumbSrc]: true }))}
                    className="h-full w-full object-contain object-center opacity-100"
                    style={{ filter: 'none', mixBlendMode: 'normal' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
