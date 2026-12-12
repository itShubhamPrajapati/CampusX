import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button.jsx';

export function ErrorState({
  title = 'Something went wrong',
  message = 'We could not complete your request. Please try again.',
  onRetry = null,
}) {
  return (
    <div
      role="alert"
      className="cx-enter flex flex-col items-center justify-center rounded-xl border border-error/25 bg-surface px-6 py-10 text-center shadow-card"
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-error-container text-on-error-container">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-title text-base font-semibold text-on-surface">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-secondary-text">{message}</p>
      {onRetry && (
        <Button variant="primary" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}
