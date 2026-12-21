import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-primary text-on-primary hover:bg-secondary/90 hover:shadow-elevated focus-visible:ring-primary shadow-card active:scale-[0.985]',
  secondary:
    'bg-secondary-container text-on-secondary-container border border-outline hover:bg-outline focus-visible:ring-primary active:scale-[0.985]',
  outline:
    'border border-outline bg-surface text-on-surface hover:bg-surface-container-low hover:border-primary/40 focus-visible:ring-primary active:scale-[0.985]',
  ghost:
    'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface focus-visible:ring-outline-variant active:scale-[0.985]',
  danger:
    'bg-primary text-on-primary border border-primary hover:bg-secondary/90 focus-visible:ring-primary shadow-card active:scale-[0.985]',
};

const SIZE_CLASSES = {
  sm: 'min-h-[36px] px-3 py-1.5 text-sm rounded-lg',
  md: 'min-h-[40px] px-4 py-2 text-sm rounded-lg',
  lg: 'min-h-[44px] px-6 py-2.5 text-sm rounded-lg',
};

export const Button = forwardRef(function Button(
  {
    as: Component = 'button',
    variant = 'primary',
    size = 'md',
    isLoading = false,
    disabled = false,
    className = '',
    children,
    ...props
  },
  ref
) {
  const isDisabled = disabled || isLoading;
  const classes = [
    'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-button-feedback ease-button-feedback',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
    'disabled:opacity-55 disabled:cursor-not-allowed',
    VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
    SIZE_CLASSES[size] || SIZE_CLASSES.md,
    className,
  ].join(' ');

  return (
    <Component
      ref={ref}
      className={classes}
      disabled={Component === 'button' ? isDisabled : undefined}
      {...props}
    >
      {isLoading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
      {children}
    </Component>
  );
});
