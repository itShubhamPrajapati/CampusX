import { Check, Circle, Info, MinusCircle } from 'lucide-react';
import { Badge } from './Badge.jsx';

/**
 * Pure server-confirmed step tracker with clear next-step guidance.
 * Strictly monochrome per CampusX DESIGN.md.
 */
export function ProgressTimeline({
  title = 'Order Progress',
  steps = [],
  nextStepText = '',
  secondaryBadge = null,
  terminalMessage = '',
}) {
  return (
    <section className="cx-surface space-y-4 p-5" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-bold text-on-surface">{title}</h2>
        {secondaryBadge && <Badge variant="neutral">{secondaryBadge}</Badge>}
      </div>

      {terminalMessage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-outline bg-background p-3.5 text-xs text-on-surface">
          <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-secondary-text" aria-hidden="true" />
          <p className="leading-relaxed">{terminalMessage}</p>
        </div>
      ) : (
        <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step, index) => {
            const isCompleted = step.state === 'done';
            const isCurrent = step.state === 'current';
            return (
              <li
                key={step.key || step.label}
                className={[
                  'flex items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors',
                  isCurrent
                    ? 'border-primary bg-primary text-on-primary'
                    : isCompleted
                      ? 'border-outline bg-surface-container-low text-on-surface'
                      : 'border-outline bg-background text-secondary-text',
                ].join(' ')}
                aria-current={isCurrent ? 'step' : undefined}
              >
                <span
                  className={[
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold',
                    isCurrent
                      ? 'border-on-primary/40 bg-on-primary text-primary'
                      : isCompleted
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-outline-variant bg-surface text-secondary-text',
                  ].join(' ')}
                >
                  {isCompleted ? (
                    <Check className="h-3 w-3" aria-hidden="true" />
                  ) : isCurrent ? (
                    <Circle className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{step.label}</p>
                  {step.detail && (
                    <p
                      className={[
                        'mt-0.5 text-[11px] leading-snug',
                        isCurrent ? 'text-on-primary/80' : 'text-secondary-text',
                      ].join(' ')}
                    >
                      {step.detail}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {nextStepText && (
        <div className="flex items-start gap-2 rounded-xl border border-outline bg-background px-3.5 py-2.5 text-xs text-secondary-text">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-on-surface">Next step:</strong> {nextStepText}
          </span>
        </div>
      )}
    </section>
  );
}
