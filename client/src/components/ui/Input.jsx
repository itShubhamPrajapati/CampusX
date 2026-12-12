import { forwardRef } from 'react';

export const Input = forwardRef(function Input(
  { error = false, className = '', icon: Icon = null, ...props },
  ref
) {
  const borderClass = error
    ? 'border-error focus:border-error focus:ring-error/20'
    : 'border-outline focus:border-primary focus:ring-primary/20';

  return (
    <div className="relative">
      {Icon && (
        <Icon
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-text"
          aria-hidden="true"
        />
      )}
      <input
        ref={ref}
        className={[
          'min-h-[40px] w-full rounded-lg border bg-surface py-2 text-sm text-on-surface placeholder:text-secondary-text',
          'transition-colors duration-state-change focus:outline-none focus:ring-2',
          'disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-secondary-text',
          Icon ? 'pl-10 pr-3.5' : 'px-3.5',
          borderClass,
          className,
        ].join(' ')}
        {...props}
      />
    </div>
  );
});
