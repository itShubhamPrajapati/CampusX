const BADGE_VARIANTS = {
  indigo: 'bg-primary-container text-on-primary-container border-outline',
  info: 'bg-info-container text-on-info-container border-outline',
  success: 'bg-primary text-on-primary border-primary',
  dark: 'bg-primary text-on-primary border-primary',
  warning: 'bg-warning-container text-on-warning-container border-outline-variant',
  error: 'bg-secondary text-on-secondary border-secondary',
  danger: 'bg-secondary text-on-secondary border-secondary',
  neutral: 'bg-surface-container-low text-on-surface-variant border-outline',
  outline: 'bg-surface text-on-surface border-outline-variant',
};

export function Badge({ variant = 'neutral', className = '', children }) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral,
        className,
      ].join(' ')}
    >
      {children}
    </span>
  );
}
