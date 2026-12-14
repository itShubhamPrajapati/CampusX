import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import './GradualBlur.css';

const useSafeLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const CURVE_FNS = {
  linear: (t) => t,
  bezier: (t) => t * t * (3 - 2 * t),
  'ease-in': (t) => t * t,
  'ease-out': (t) => 1 - (1 - t) * (1 - t),
  'ease-in-out': (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
};

const EDGE_GRADIENT_DIRS = {
  top: 'to top',
  bottom: 'to bottom',
  left: 'to left',
  right: 'to right',
};

function clampUnit(value) {
  return Math.min(Math.max(value, 0), 1);
}

function formatCssLength(value) {
  return typeof value === 'number' ? `${value}px` : value;
}

function formatCssDuration(value) {
  return typeof value === 'number' ? `${value}s` : value;
}

function resolveScrollContainer(containerProp, overlayNode, targetMode, isVertical) {
  if (containerProp) {
    if (typeof containerProp === 'string') return document.querySelector(containerProp);
    return 'current' in containerProp ? containerProp.current : containerProp;
  }
  if (targetMode === 'page') return window;

  const parentNode = overlayNode.parentElement;
  if (!parentNode) return null;

  const isScrollable = (el) => {
    const computed = window.getComputedStyle(el);
    return /(auto|scroll|overlay)/.test(isVertical ? computed.overflowY : computed.overflowX);
  };

  const scrollableSibling = Array.from(parentNode.children).find(
    (child) => child !== overlayNode && isScrollable(child),
  );
  return scrollableSibling || (isScrollable(parentNode) ? parentNode : null);
}

export function GradualBlur({
  position = 'bottom',
  target = 'parent',
  height = '6rem',
  width,
  strength = 2,
  layers = 8,
  curve = 'linear',
  exponential = true,
  opacity = 1,
  saturation = 1,
  tint = 'transparent',
  autoHide = false,
  container,
  hoverIntensity = 1,
  duration = 0.3,
  easing = 'ease-out',
  zIndex = 1000,
  className = '',
  style,
}) {
  const rootRef = useRef(null);
  const activeEdge = EDGE_GRADIENT_DIRS[position] ? position : 'bottom';
  const isVertical = activeEdge === 'top' || activeEdge === 'bottom';

  const layerConfig = useMemo(() => {
    const layerCount = Math.min(Math.max(Math.round(layers) || 1, 1), 16);
    const curveFn = CURVE_FNS[curve] || CURVE_FNS.linear;
    const peakBlurPx = Math.max(strength, 0) * 12;

    const getBlurAtProgress = (progress) => {
      const eased = curveFn(clampUnit(progress));
      return peakBlurPx * (exponential ? (Math.pow(2, 4 * eased) - 1) / 15 : eased);
    };

    const perLayerSaturation = Math.pow(Math.max(saturation, 0), 1 / layerCount);
    const transitionTiming = `${formatCssDuration(duration)} ${easing}`;
    const gradientDir = EDGE_GRADIENT_DIRS[activeEdge];
    const blurSteps = [];

    for (let idx = 0; idx < layerCount; idx += 1) {
      const lowerBlur = getBlurAtProgress(idx / layerCount);
      const upperBlur = getBlurAtProgress((idx + 1) / layerCount);
      const stepRadius = Math.sqrt(Math.max(upperBlur * upperBlur - lowerBlur * lowerBlur, 0));

      const filterParts = [
        `blur(calc(${stepRadius.toFixed(3)}px * var(--gradual-blur-reveal, 1) * var(--gradual-blur-hover, 1)))`,
      ];
      if (perLayerSaturation !== 1) {
        filterParts.push(
          `saturate(calc(1 + ${(perLayerSaturation - 1).toFixed(4)} * var(--gradual-blur-reveal, 1)))`,
        );
      }

      const filterRule = filterParts.join(' ');
      const startPct = ((idx / layerCount) * 100).toFixed(2);
      const endPct = (((idx + 1) / layerCount) * 100).toFixed(2);
      const maskRule = `linear-gradient(${gradientDir}, transparent ${startPct}%, #000 ${endPct}%)`;

      blurSteps.push({
        position: 'absolute',
        inset: 0,
        borderRadius: 'inherit',
        backdropFilter: filterRule,
        WebkitBackdropFilter: filterRule,
        maskImage: maskRule,
        WebkitMaskImage: maskRule,
        opacity,
        transition: `backdrop-filter ${transitionTiming}, -webkit-backdrop-filter ${transitionTiming}`,
      });
    }

    const alphaStops = Array.from({ length: 9 }, (_, stopIndex) => {
      const ratio = stopIndex / 8;
      const curved = curveFn(ratio);
      const smoothAlpha = curved * curved * curved * (curved * (curved * 6 - 15) + 10);
      return `rgba(0, 0, 0, ${smoothAlpha.toFixed(3)}) ${(ratio * 100).toFixed(1)}%`;
    }).join(', ');

    const washMask = `linear-gradient(${gradientDir}, ${alphaStops})`;
    const tintOverlay =
      tint && tint !== 'transparent'
        ? {
            position: 'absolute',
            inset: 0,
            borderRadius: 'inherit',
            background: tint,
            maskImage: washMask,
            WebkitMaskImage: washMask,
            opacity: 'calc(var(--gradual-blur-reveal, 1) * min(var(--gradual-blur-hover, 1), 1))',
            transition: `opacity ${transitionTiming}`,
          }
        : null;

    return { blurSteps, tintOverlay };
  }, [layers, curve, strength, exponential, saturation, duration, easing, activeEdge, opacity, tint]);

  useSafeLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return undefined;

    if (!autoHide) {
      node.style.removeProperty('--gradual-blur-reveal');
      return undefined;
    }

    const scroller = resolveScrollContainer(container, node, target, isVertical);
    if (!scroller) return undefined;

    const scrollElement = scroller instanceof Element ? scroller : null;
    const isLeadingEdge = activeEdge === 'top' || activeEdge === 'left';

    const syncRevealRatio = () => {
      const docEl = document.documentElement;
      const scrollOffset = scrollElement
        ? isVertical
          ? scrollElement.scrollTop
          : scrollElement.scrollLeft
        : isVertical
          ? window.scrollY
          : window.scrollX;

      const maxScroll = scrollElement
        ? isVertical
          ? scrollElement.scrollHeight - scrollElement.clientHeight
          : scrollElement.scrollWidth - scrollElement.clientWidth
        : isVertical
          ? docEl.scrollHeight - window.innerHeight
          : docEl.scrollWidth - window.innerWidth;

      const rect = node.getBoundingClientRect();
      const spanPx = Math.max(isVertical ? rect.height : rect.width, 1);
      const remainingPx = isLeadingEdge ? scrollOffset : maxScroll - scrollOffset;
      node.style.setProperty('--gradual-blur-reveal', clampUnit(remainingPx / spanPx).toFixed(3));
    };

    syncRevealRatio();
    const scrollTarget = scrollElement ?? window;
    scrollTarget.addEventListener('scroll', syncRevealRatio, { passive: true });
    window.addEventListener('resize', syncRevealRatio);

    const observedTarget = scrollElement ?? document.body;
    const resizeObserver =
      observedTarget && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncRevealRatio) : null;
    if (resizeObserver && observedTarget) {
      resizeObserver.observe(observedTarget);
      if (scrollElement?.firstElementChild) resizeObserver.observe(scrollElement.firstElementChild);
    }

    return () => {
      scrollTarget.removeEventListener('scroll', syncRevealRatio);
      window.removeEventListener('resize', syncRevealRatio);
      resizeObserver?.disconnect();
    };
  }, [autoHide, container, target, activeEdge, isVertical]);

  useEffect(() => {
    const node = rootRef.current;
    if (!node || hoverIntensity === 1) return undefined;

    let rafId = 0;
    let isInside = false;
    let lastPointer = null;

    const evaluateHover = () => {
      rafId = 0;
      if (!lastPointer) return;
      const rect = node.getBoundingClientRect();
      const hovering =
        lastPointer.x >= rect.left &&
        lastPointer.x <= rect.right &&
        lastPointer.y >= rect.top &&
        lastPointer.y <= rect.bottom;
      if (hovering === isInside) return;
      isInside = hovering;
      node.style.setProperty('--gradual-blur-hover', isInside ? String(Math.max(hoverIntensity, 0)) : '1');
    };

    const handlePointerMove = (event) => {
      lastPointer = { x: event.clientX, y: event.clientY };
      if (!rafId) rafId = window.requestAnimationFrame(evaluateHover);
    };

    const handlePointerLeave = () => {
      lastPointer = null;
      isInside = false;
      node.style.setProperty('--gradual-blur-hover', '1');
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', handlePointerLeave);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
      node.style.removeProperty('--gradual-blur-hover');
    };
  }, [hoverIntensity]);

  const depthSize = formatCssLength(isVertical ? height : (width ?? height));
  const bandSpan = isVertical && width != null ? formatCssLength(width) : null;
  const inheritCorners = target !== 'page' && !bandSpan;
  const cornerRadius = (edgeA, edgeB) =>
    inheritCorners && (activeEdge === edgeA || activeEdge === edgeB) ? 'inherit' : undefined;

  const containerStyle = {
    position: target === 'page' ? 'fixed' : 'absolute',
    zIndex,
    borderTopLeftRadius: cornerRadius('top', 'left'),
    borderTopRightRadius: cornerRadius('top', 'right'),
    borderBottomLeftRadius: cornerRadius('bottom', 'left'),
    borderBottomRightRadius: cornerRadius('bottom', 'right'),
    top: activeEdge === 'bottom' ? undefined : 0,
    bottom: activeEdge === 'top' ? undefined : 0,
    left: activeEdge === 'right' ? undefined : 0,
    right: activeEdge === 'left' ? undefined : 0,
    height: isVertical ? depthSize : undefined,
    width: isVertical ? (bandSpan ?? undefined) : depthSize,
    marginInline: bandSpan ? 'auto' : undefined,
    ...style,
  };

  return (
    <div
      ref={rootRef}
      className={className ? `gradual-blur ${className}` : 'gradual-blur'}
      style={containerStyle}
      aria-hidden="true"
    >
      {layerConfig.blurSteps.map((stepStyle, index) => (
        <div key={index} style={stepStyle} />
      ))}
      {layerConfig.tintOverlay ? <div style={layerConfig.tintOverlay} /> : null}
    </div>
  );
}

export default GradualBlur;
