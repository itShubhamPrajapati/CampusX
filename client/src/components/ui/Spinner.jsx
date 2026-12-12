import { Loader2 } from 'lucide-react';

export function Spinner({ size = 'md', label = 'Loading...', fullHeight = false }) {
  const sizeClass =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-8 w-8' : 'h-6 w-6';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-center gap-2.5 text-secondary-text ${
        fullHeight ? 'min-h-[240px]' : 'py-4'
      }`}
    >
      <Loader2 className={`${sizeClass} animate-spin text-primary`} aria-hidden="true" />
      {label && <span className="text-sm font-medium">{label}</span>}
    </div>
  );
}
