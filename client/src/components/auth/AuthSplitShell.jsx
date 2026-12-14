import { CheckCircle2, GraduationCap, QrCode, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import AnimatedContent from '../ui/AnimatedContent.jsx';

export function AuthSplitShell({
  asideTitle = 'Your verified college marketplace.',
  asideSubtitle = 'Access peer equipment rentals, booking calendars, QR campus handovers, and student micro-services inside your verified college.',
  steps = null,
  footerNote = 'Protected campus access • Verified students only',
  children,
}) {
  return (
    <div className="grid min-h-[calc(100vh-4rem)] min-w-0 grid-cols-1 lg:grid-cols-12">
      {/* Stitch Dark Navy Left Panel */}
      <aside className="hidden flex-col justify-between bg-secondary p-8 text-on-secondary lg:col-span-5 lg:flex xl:p-12">
        <Link
          to="/"
          className="inline-flex w-fit items-center gap-2.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-on-primary">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-title text-base font-bold text-on-secondary">CampusX</span>
        </Link>

        <div className="max-w-md space-y-6">
          <div className="space-y-3">
            <h2 className="font-headline text-3xl font-bold leading-tight text-on-secondary">
              {asideTitle}
            </h2>
            <p className="text-sm leading-relaxed text-on-secondary/80">{asideSubtitle}</p>
          </div>

          {Array.isArray(steps) && steps.length > 0 ? (
            <ol className="space-y-4 border-t border-on-secondary/15 pt-5">
              {steps.map((step, index) => (
                <li key={step.title} className="flex items-start gap-3">
                  <span
                    className={[
                      'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                      step.completed
                        ? 'bg-success text-on-success'
                        : step.active
                          ? 'bg-primary text-on-primary'
                          : 'bg-on-secondary/15 text-on-secondary/80',
                    ].join(' ')}
                  >
                    {step.completed ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-on-secondary">{step.title}</p>
                    <p className="text-xs text-on-secondary/70">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <div className="space-y-2.5 border-t border-on-secondary/15 pt-5 text-sm text-on-secondary/90">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-on-secondary/75" aria-hidden="true" />
                <span>Verified college email &amp; administrator ID approval</span>
              </div>
              <div className="flex items-center gap-2.5">
                <QrCode className="h-4 w-4 shrink-0 text-on-secondary/75" aria-hidden="true" />
                <span>QR-verified campus pickup &amp; return ledger</span>
              </div>
            </div>
          )}
        </div>

        <p className="text-xs text-on-secondary/60">{footerNote}</p>
      </aside>

      {/* Crisp Glass Form Surface */}
      <div className="flex min-w-0 flex-col items-center justify-center overflow-x-clip bg-background bg-[radial-gradient(#d4d4d4_1px,transparent_1px)] px-4 py-10 [background-size:18px_18px] sm:px-8 lg:col-span-7 lg:py-12">
        <AnimatedContent trigger="mount" distance={24} duration={0.55} className="w-full min-w-0 max-w-lg">
          {children}
        </AnimatedContent>
      </div>
    </div>
  );
}
