import { Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from './Button.jsx';

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = '',
  action = null,
  actionLabel = '',
  onAction = null,
}) {
  let renderedAction = action;
  if (!renderedAction && actionLabel && onAction) {
    renderedAction =
      typeof onAction === 'string' ? (
        <Button as={Link} to={onAction} variant="primary" size="sm">
          {actionLabel}
        </Button>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      );
  }

  return (
    <div className="cx-enter flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant/60 bg-surface px-6 py-9 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-outline bg-background text-secondary-text">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-title text-base font-bold text-on-surface">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-xs leading-relaxed text-secondary-text sm:text-sm">
          {description}
        </p>
      )}
      {renderedAction && <div className="mt-4">{renderedAction}</div>}
    </div>
  );
}
