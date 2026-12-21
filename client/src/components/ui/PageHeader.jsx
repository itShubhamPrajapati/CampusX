import { Badge } from './Badge.jsx';

export function PageHeader({
  eyebrow = '',
  eyebrowIcon: EyebrowIcon = null,
  eyebrowVariant = 'neutral',
  title,
  description = '',
  actions = null,
  className = '',
}) {
  return (
    <header
      className={[
        'flex flex-col gap-4 border-b border-outline pb-5 sm:flex-row sm:items-end sm:justify-between sm:pb-6',
        className,
      ].join(' ')}
    >
      <div className="min-w-0 space-y-2">
        {eyebrow && (
          <Badge variant={eyebrowVariant} className="max-w-full whitespace-normal text-left leading-snug">
            {EyebrowIcon && <EyebrowIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            {eyebrow}
          </Badge>
        )}
        <h1 className="font-headline text-2xl font-extrabold leading-tight tracking-tight text-on-surface sm:text-3xl lg:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm leading-relaxed text-secondary-text">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {actions}
        </div>
      )}
    </header>
  );
}
