import { forwardRef } from 'react';

export const Select = forwardRef(function Select(
  { error = false, className = '', children, ...props },
  ref
) {
  const borderClass = error
    ? 'border-error focus:border-error focus:ring-error/20'
    : 'border-outline focus:border-primary focus:ring-primary/20';

  return (
    <select
      ref={ref}
      className={[
        'min-h-[40px] w-full rounded-lg border bg-surface px-3.5 py-2 text-sm text-on-surface',
        'transition-colors duration-state-change focus:outline-none focus:ring-2',
        'disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-secondary-text',
        borderClass,
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </select>
  );
});
