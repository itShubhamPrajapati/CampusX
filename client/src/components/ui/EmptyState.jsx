import { Inbox } from 'lucide-react';

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = '',
  action = null,
}) {
  return (
    <div className="cx-enter flex flex-col items-center justify-center rounded-xl border border-outline bg-surface px-6 py-12 text-center shadow-card">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-outline bg-surface-container-low text-secondary-text">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="font-title text-base font-semibold text-on-surface">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-secondary-text">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
