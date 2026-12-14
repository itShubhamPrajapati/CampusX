import { forwardRef } from 'react';

export const Textarea = forwardRef(function Textarea(
  { error = false, className = '', rows = 3, ...props },
  ref
) {
  const borderClass = error
    ? 'border-error focus:border-error focus:ring-error/20'
    : 'border-outline focus:border-primary focus:ring-primary/20';

  return (
    <textarea
      ref={ref}
      rows={rows}
      className={[
        'w-full rounded-lg border bg-surface px-3.5 py-2.5 text-sm text-on-surface placeholder:text-secondary-text',
        'transition-colors duration-state-change focus:outline-none focus:ring-2',
        'disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-secondary-text',
        borderClass,
        className,
      ].join(' ')}
      {...props}
    />
  );
});
