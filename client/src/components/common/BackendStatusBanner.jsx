import { Loader2, RefreshCw, WifiOff } from 'lucide-react';
import { useBackendReadiness } from '../../hooks/useBackendReadiness.js';
import { Button } from '../ui/Button.jsx';

export function BackendStatusBanner() {
  const { hasProvider, isWaking, isUnavailable, retryReadiness } = useBackendReadiness();

  if (!hasProvider || (!isWaking && !isUnavailable)) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-outline bg-surface/90 backdrop-blur-md"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 text-on-surface">
          {isWaking ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" aria-hidden="true" />
          ) : (
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          )}
          <span className="font-medium">
            {isWaking
              ? 'Waking up CampusX backend services... Public browsing is ready; login and data actions will unlock automatically.'
              : 'CampusX backend is taking longer than usual to respond (free-tier cold start).'}
          </span>
        </div>
        {isUnavailable ? (
          <Button type="button" size="sm" variant="outline" onClick={() => retryReadiness()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        ) : null}
      </div>
    </div>
  );
}
