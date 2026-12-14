import { useEffect, useRef } from 'react';
import './ShinyText.css';

const EASING_MAP = {
  linear: (progress) => progress,
  smooth: (progress) => 0.5 - Math.cos(Math.PI * progress) / 2,
  snappy: (progress) =>
    progress < 0.5 ? 16 * Math.pow(progress, 5) : 1 - Math.pow(-2 * progress + 2, 5) / 2,
};

const VALID_TRIGGERS = new Set(['loop', 'hover', 'view']);
const STOP_STEPS = [0, 0.2, 0.4, 0.6, 0.8, 1];

function clampValue(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function parseCssColor(rawColor) {
  if (typeof rawColor !== 'string') return null;
  const trimmed = rawColor.trim();

  // Fast-path #RGB / #RRGGBB / #RRGGBBAA without touching canvas (avoids jsdom canvas warnings)
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b, a].every(Number.isFinite)) return [r, g, b, a];
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b, a].every(Number.isFinite)) return [r, g, b, a];
    }
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i,
  );
  if (rgbMatch) {
    return [
      Number(rgbMatch[1]),
      Number(rgbMatch[2]),
      Number(rgbMatch[3]),
      rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1,
    ];
  }

  return null;
}

function interpolateRgba(baseRgba, shineRgba, weight) {
  const gammaMix = (c1, c2) =>
    Math.round(
      Math.pow(
        Math.pow(c1 / 255, 2.2) * (1 - weight) + Math.pow(c2 / 255, 2.2) * weight,
        1 / 2.2,
      ) * 255,
    );

  const alpha = baseRgba[3] * (1 - weight) + shineRgba[3] * weight;
  if (alpha <= 0) return 'rgba(0, 0, 0, 0)';

  const r =
    baseRgba[3] === shineRgba[3]
      ? gammaMix(baseRgba[0], shineRgba[0])
      : Math.round((baseRgba[0] * baseRgba[3] * (1 - weight) + shineRgba[0] * shineRgba[3] * weight) / alpha);
  const g =
    baseRgba[3] === shineRgba[3]
      ? gammaMix(baseRgba[1], shineRgba[1])
      : Math.round((baseRgba[1] * baseRgba[3] * (1 - weight) + shineRgba[1] * shineRgba[3] * weight) / alpha);
  const b =
    baseRgba[3] === shineRgba[3]
      ? gammaMix(baseRgba[2], shineRgba[2])
      : Math.round((baseRgba[2] * baseRgba[3] * (1 - weight) + shineRgba[2] * shineRgba[3] * weight) / alpha);

  return `rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 1000) / 1000})`;
}

export function ShinyText({
  text,
  children,
  color = '#b5b5b5',
  shineColor = '#ffffff',
  speed = 2,
  delay = 0,
  angle = 120,
  shineWidth = 40,
  softness = 0.8,
  bands = 1,
  glow = 0,
  direction = 'left',
  easing = 'smooth',
  trigger = 'loop',
  yoyo = false,
  followPointer = false,
  pauseOnHover = false,
  disabled = false,
  className = '',
  style,
}) {
  const rootRef = useRef(null);
  const glowRef = useRef(null);
  const configRef = useRef(null);
  const refreshRef = useRef(null);
  const displayContent = children ?? text;

  configRef.current = {
    color,
    shineColor,
    speed: Math.max(0.1, speed),
    delay: Math.max(0, delay),
    angle,
    shineWidth: clampValue(shineWidth, 2, 200),
    softness: clampValue(softness, 0, 1),
    bands: clampValue(Math.round(bands), 1, 3),
    glow: clampValue(glow, 0, 1),
    travelSign: direction === 'right' ? 1 : -1,
    easeFn: EASING_MAP[easing] ?? EASING_MAP.smooth,
    triggerMode: VALID_TRIGGERS.has(trigger) ? trigger : 'loop',
    yoyo,
    followPointer,
    pauseOnHover,
    disabled,
  };

  useEffect(() => {
    refreshRef.current?.();
  });

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

    const animState = {
      position: null,
      velocity: 0,
      phase: 'idle',
      startPos: 0,
      endPos: 0,
      startedAt: 0,
      durationMs: 1,
      resumeAt: 0,
      reversed: false,
      hovered: false,
      pointerPos: 0,
      inViewport: true,
      hasPlayedInView: false,
      colorCacheKey: '',
    };

    let baseRgba = null;
    let shineRgba = null;
    let transparentShineRgba = null;
    let frameId = 0;
    let timeoutId = 0;
    let lastTimestamp = 0;
    let mounted = true;

    const getMarginExtent = () => {
      const cfg = configRef.current;
      return cfg.shineWidth / 2 + (cfg.bands - 1) * cfg.shineWidth * 1.3 + 2;
    };

    const getEntryPos = () => (configRef.current.travelSign > 0 ? -getMarginExtent() : 100 + getMarginExtent());
    const getExitPos = () => (configRef.current.travelSign > 0 ? 100 + getMarginExtent() : -getMarginExtent());
    const getNearestEdge = () => (animState.pointerPos < 50 ? -getMarginExtent() : 100 + getMarginExtent());

    const buildSweepGradient = (centerPos, fillRgba) => {
      const cfg = configRef.current;
      const halfWidth = cfg.shineWidth / 2;
      const solidCore = halfWidth * (1 - cfg.softness);
      const featherWidth = halfWidth - solidCore;
      const gradientStops = [];

      for (let bandIndex = 0; bandIndex < cfg.bands; bandIndex += 1) {
        const bandCenter = centerPos - cfg.travelSign * bandIndex * cfg.shineWidth * 1.3;
        const bandStrength = 1 - bandIndex * 0.28;

        for (const side of [-1, 1]) {
          for (const step of STOP_STEPS) {
            const stopPercent = bandCenter + side * (solidCore + featherWidth * (1 - step));
            const smoothWeight = step * step * (3 - 2 * step) * bandStrength;
            gradientStops.push([stopPercent, smoothWeight]);
          }
        }
      }

      gradientStops.sort((a, b) => a[0] - b[0]);
      const serializedStops = gradientStops
        .map(([pct, weight]) => `${interpolateRgba(fillRgba, shineRgba, weight)} ${pct.toFixed(2)}%`)
        .join(', ');
      const edgeColor = interpolateRgba(fillRgba, shineRgba, 0);
      return `linear-gradient(${cfg.angle}deg, ${edgeColor} 0%, ${serializedStops}, ${edgeColor} 100%)`;
    };

    const renderStyles = () => {
      const cfg = configRef.current;
      const key = `${cfg.color}|${cfg.shineColor}`;
      if (key !== animState.colorCacheKey) {
        animState.colorCacheKey = key;
        baseRgba = parseCssColor(cfg.color);
        shineRgba = parseCssColor(cfg.shineColor);
        transparentShineRgba = shineRgba ? [shineRgba[0], shineRgba[1], shineRgba[2], 0] : null;
      }

      if (!baseRgba || !shineRgba || animState.position === null || cfg.disabled || prefersReducedMotion) {
        node.style.backgroundImage = `linear-gradient(${cfg.color}, ${cfg.color})`;
        if (glowRef.current) glowRef.current.style.backgroundImage = 'none';
        return;
      }

      node.style.backgroundImage = buildSweepGradient(animState.position, baseRgba);
      if (glowRef.current && transparentShineRgba) {
        glowRef.current.style.backgroundImage = buildSweepGradient(animState.position, transparentShineRgba);
        glowRef.current.style.opacity = String(cfg.glow);
      }
    };

    const beginSweep = (from, to, now) => {
      const cfg = configRef.current;
      const totalSpan = Math.abs(getExitPos() - getEntryPos()) || 1;
      animState.phase = 'sweep';
      animState.startPos = from;
      animState.endPos = to;
      animState.startedAt = now;
      animState.durationMs = cfg.speed * 1000 * Math.max(0.15, Math.abs(to - from) / totalSpan);
    };

    function scheduleNextFrame() {
      if (frameId || !mounted || prefersReducedMotion) return;
      window.clearTimeout(timeoutId);
      timeoutId = 0;
      lastTimestamp = performance.now();
      frameId = window.requestAnimationFrame(stepFrame);
    }

    function stepFrame(now) {
      frameId = 0;
      if (!mounted) return;
      const cfg = configRef.current;
      const dt = Math.min(0.05, Math.max(0, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      if (cfg.disabled || prefersReducedMotion) {
        animState.position = null;
        animState.phase = 'idle';
        renderStyles();
        return;
      }

      if (cfg.followPointer && animState.hovered) {
        if (animState.position === null) animState.position = getNearestEdge();
        const springStiffness = 220;
        animState.velocity +=
          ((animState.pointerPos - animState.position) * springStiffness -
            animState.velocity * 2 * Math.sqrt(springStiffness)) *
          dt;
        animState.position += animState.velocity * dt;
        animState.phase = 'follow';
        renderStyles();
        frameId = window.requestAnimationFrame(stepFrame);
        return;
      }

      if (animState.phase === 'follow') {
        animState.velocity = 0;
        beginSweep(animState.position ?? getNearestEdge(), getNearestEdge(), now);
      }

      if (animState.phase === 'sweep') {
        if (cfg.pauseOnHover && animState.hovered) {
          animState.startedAt += dt * 1000;
          frameId = window.requestAnimationFrame(stepFrame);
          return;
        }
        const rawProgress = clampValue((now - animState.startedAt) / animState.durationMs, 0, 1);
        animState.position = animState.startPos + (animState.endPos - animState.startPos) * cfg.easeFn(rawProgress);
        renderStyles();
        if (rawProgress < 1) {
          frameId = window.requestAnimationFrame(stepFrame);
          return;
        }
        if (cfg.triggerMode !== 'loop') {
          animState.phase = 'idle';
          animState.position = null;
          renderStyles();
          return;
        }
        animState.phase = 'wait';
        animState.resumeAt = now + cfg.delay * 1000;
      }

      if (animState.phase === 'wait') {
        if (!animState.inViewport) return;
        if (now < animState.resumeAt) {
          window.clearTimeout(timeoutId);
          timeoutId = window.setTimeout(scheduleNextFrame, animState.resumeAt - now);
          return;
        }
        if (cfg.yoyo) {
          animState.reversed = !animState.reversed;
          beginSweep(
            animState.reversed ? getExitPos() : getEntryPos(),
            animState.reversed ? getEntryPos() : getExitPos(),
            now,
          );
        } else {
          beginSweep(getEntryPos(), getExitPos(), now);
        }
        frameId = window.requestAnimationFrame(stepFrame);
        return;
      }

      if (animState.phase === 'idle' && cfg.triggerMode === 'loop' && animState.inViewport) {
        animState.reversed = false;
        beginSweep(getEntryPos(), getExitPos(), now);
        frameId = window.requestAnimationFrame(stepFrame);
      }
    }

    const computePointerPercent = (event) => {
      const cfg = configRef.current;
      const rect = node.getBoundingClientRect();
      const rad = (cfg.angle * Math.PI) / 180;
      const dx = Math.sin(rad);
      const dy = -Math.cos(rad);
      const span = Math.abs(rect.width * dx) + Math.abs(rect.height * dy) || 1;
      const offset =
        (event.clientX - rect.left - rect.width / 2) * dx +
        (event.clientY - rect.top - rect.height / 2) * dy;
      return 50 + (offset / span) * 100;
    };

    const handlePointerEnter = (event) => {
      const cfg = configRef.current;
      animState.hovered = true;
      animState.pointerPos = computePointerPercent(event);
      if (cfg.disabled || prefersReducedMotion) return;
      if (cfg.followPointer) {
        if (animState.position === null) animState.position = getNearestEdge();
      } else if (cfg.triggerMode === 'hover' && animState.phase === 'idle') {
        beginSweep(getEntryPos(), getExitPos(), performance.now());
      }
      scheduleNextFrame();
    };

    const handlePointerMove = (event) => {
      animState.pointerPos = computePointerPercent(event);
      if (configRef.current.followPointer) scheduleNextFrame();
    };

    const handlePointerLeave = () => {
      animState.hovered = false;
      scheduleNextFrame();
    };

    let intersectionObserver = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver((entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);
        animState.inViewport = isVisible;
        const cfg = configRef.current;
        if (!isVisible) return;
        if (cfg.triggerMode === 'view' && !animState.hasPlayedInView && !prefersReducedMotion && !cfg.disabled) {
          animState.hasPlayedInView = true;
          beginSweep(getEntryPos(), getExitPos(), performance.now());
        }
        scheduleNextFrame();
      });
      intersectionObserver.observe(node);
    }

    node.addEventListener('pointerenter', handlePointerEnter);
    node.addEventListener('pointermove', handlePointerMove);
    node.addEventListener('pointerleave', handlePointerLeave);

    refreshRef.current = () => {
      const cfg = configRef.current;
      if (cfg.disabled || prefersReducedMotion) {
        animState.position = null;
        animState.phase = 'idle';
      } else if (cfg.triggerMode !== 'loop' && animState.phase === 'wait') {
        animState.phase = 'idle';
        animState.position = null;
      }
      renderStyles();
      scheduleNextFrame();
    };

    renderStyles();
    scheduleNextFrame();

    return () => {
      mounted = false;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      intersectionObserver?.disconnect();
      node.removeEventListener('pointerenter', handlePointerEnter);
      node.removeEventListener('pointermove', handlePointerMove);
      node.removeEventListener('pointerleave', handlePointerLeave);
      refreshRef.current = null;
    };
  }, []);

  return (
    <span
      ref={rootRef}
      className={`shiny-text${className ? ` ${className}` : ''}`}
      style={{
        color,
        backgroundImage: `linear-gradient(${color}, ${color})`,
        ...style,
      }}
    >
      {displayContent}
      {glow > 0 ? (
        <span ref={glowRef} className="shiny-text__glow" aria-hidden="true">
          {displayContent}
        </span>
      ) : null}
    </span>
  );
}

export default ShinyText;
