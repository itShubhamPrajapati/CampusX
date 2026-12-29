import { useState } from 'react';
import { FileText, History, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useCurrentPrivacyNoticeQuery,
  usePrivacyNoticeHistoryQuery,
} from '../features/privacy/privacyHooks.js';
import { getConfiguredPrivacyContactEmail } from '../features/privacy/privacyLabels.js';
import { formatISTTimestamp } from '../utils/formatters.js';

export function PrivacyPolicy() {
  const currentQuery = useCurrentPrivacyNoticeQuery();
  const historyQuery = usePrivacyNoticeHistoryQuery();
  const [selectedVersion, setSelectedVersion] = useState(null);

  if (currentQuery.isLoading) {
    return (
      <PageContainer className="py-12">
        <Spinner fullHeight label="Loading standalone privacy notice..." />
      </PageContainer>
    );
  }

  if (currentQuery.isError) {
    return (
      <PageContainer className="py-12">
        <ErrorState
          title="Could Not Load Privacy Notice"
          message={currentQuery.error?.message}
          onRetry={() => currentQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const currentNotice = currentQuery.data?.data?.notice;
  const features = currentQuery.data?.data?.features;
  const history = historyQuery.data?.data?.notices || [];
  const activeNotice =
    (selectedVersion && history.find((n) => n.version === selectedVersion)) || currentNotice;

  return (
    <PageContainer className="cx-enter py-8 sm:py-12">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="cx-surface space-y-4 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge variant="neutral">
              Standalone Notice • Version {activeNotice?.version || '1.0.0'}
            </Badge>
            {activeNotice?.effectiveFrom && (
              <span className="text-xs tabular-nums text-secondary-text">
                Effective: {formatISTTimestamp(activeNotice.effectiveFrom)}
              </span>
            )}
          </div>

          <h1 className="font-display text-2xl font-bold text-on-surface sm:text-3xl">
            {activeNotice?.title || 'CampusX Standalone Privacy Notice'}
          </h1>
          <p className="text-sm leading-relaxed text-secondary-text">{activeNotice?.summary}</p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Button as={Link} to="/dashboard/privacy" variant="primary" size="sm">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Open Student Privacy Center
            </Button>
            <Button as={Link} to="/register" variant="outline" size="sm">
              Create Student Account
            </Button>
          </div>
        </header>

        <section
          aria-labelledby="privacy-contact-heading"
          className="cx-surface grid gap-4 p-6 sm:grid-cols-2"
        >
          <div className="space-y-2">
            <h2
              id="privacy-contact-heading"
              className="flex items-center gap-2 font-display text-base font-bold text-on-surface"
            >
              <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
              Privacy &amp; Grievance Contact
            </h2>
            <p className="text-xs text-secondary-text">
              <strong className="text-on-surface">
                {activeNotice?.dataFiduciaryContact?.name || 'CampusX Privacy Officer'}
              </strong>{' '}
              ({activeNotice?.dataFiduciaryContact?.role || 'Grievance Officer'})
            </p>
            {(() => {
              const contactEmail = getConfiguredPrivacyContactEmail(
                activeNotice?.dataFiduciaryContact?.email
              );
              return contactEmail ? (
                <p className="font-mono text-xs text-on-surface">{contactEmail}</p>
              ) : (
                <p className="rounded-lg border border-outline bg-background px-3 py-2 text-xs text-secondary-text">
                  Direct email contact is not yet configured for this environment. Please sign in
                  and submit a grievance from the{' '}
                  <Link
                    to="/dashboard/privacy"
                    className="font-semibold text-on-surface underline underline-offset-2"
                  >
                    Student Privacy Center
                  </Link>
                  .
                </p>
              );
            })()}
            <p className="text-xs text-secondary-text">
              Published Grievance SLA: up to{' '}
              <strong className="tabular-nums text-on-surface">
                {features?.configuredDeadlines?.grievanceSlaDays ?? 30} days
              </strong>{' '}
              (DPDP Rule 14 statutory maximum cap: 90 days).
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
              <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
              Data Protection Board of India (DPBI) &amp; Storage Summary
            </h2>
            <p className="text-xs leading-relaxed text-secondary-text">
              {activeNotice?.dpbiComplaintInfo}
            </p>
            <p className="text-xs text-secondary-text">
              Browser storage: zero <code className="font-mono">localStorage</code>, zero{' '}
              <code className="font-mono">sessionStorage</code>, and zero behavioral tracking
              cookies. Authentication uses an in-memory JWT and a single{' '}
              <code className="font-mono">HttpOnly</code> refresh cookie.
            </p>
          </div>
        </section>

        <section aria-labelledby="itemized-categories-heading" className="space-y-4">
          <h2
            id="itemized-categories-heading"
            className="flex items-center gap-2 font-display text-lg font-bold text-on-surface"
          >
            <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
            Itemized Personal Data Categories &amp; Processing Purposes
          </h2>
          <div className="space-y-4">
            {(activeNotice?.sections || []).map((section) => (
              <article key={section.id} className="cx-surface space-y-3 p-5 sm:p-6">
                <h3 className="font-display text-base font-bold text-on-surface">{section.title}</h3>
                <div className="grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-on-surface">Personal Data Collected</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-secondary-text">
                      {(section.dataCategories || []).map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold text-on-surface">Specific Purposes &amp; Services</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-secondary-text">
                      {(section.processingPurposes || []).map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="grid gap-2 border-t border-outline pt-3 text-xs text-secondary-text sm:grid-cols-2">
                  <p>
                    <strong className="text-on-surface">Lawful Basis:</strong> {section.legalBasis}
                  </p>
                  <p>
                    <strong className="text-on-surface">Recipients / Processors:</strong>{' '}
                    {(section.recipientsAndProcessors || []).join(', ')}
                  </p>
                </div>
                <p className="text-xs text-secondary-text">
                  <strong className="text-on-surface">Retention &amp; Erasure:</strong>{' '}
                  {section.retentionSummary}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="purposes-breakdown-heading" className="cx-surface space-y-4 p-6">
          <h2
            id="purposes-breakdown-heading"
            className="font-display text-lg font-bold text-on-surface"
          >
            Purpose-Specific Consent &amp; Withdrawal Impact
          </h2>
          <div className="divide-y divide-outline">
            {(activeNotice?.purposes || []).map((purpose) => (
              <div key={purpose.purposeKey} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-on-surface">{purpose.title}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="neutral">
                      {purpose.requiredForCoreService ? 'Core / Safeguard' : 'Optional'}
                    </Badge>
                    <Badge variant="neutral">
                      {purpose.withdrawable ? 'Withdrawable' : 'Mandatory Safeguard'}
                    </Badge>
                  </div>
                </div>
                <p className="text-xs text-secondary-text">{purpose.description}</p>
                <p className="text-xs text-secondary-text">
                  <strong className="text-on-surface">Basis:</strong> {purpose.legalBasis}
                  {purpose.withdrawalImpact ? ` • ${purpose.withdrawalImpact}` : ''}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="notice-history-heading" className="cx-surface space-y-3 p-6">
          <h2
            id="notice-history-heading"
            className="flex items-center gap-2 font-display text-base font-bold text-on-surface"
          >
            <History className="h-4 w-4 text-primary" aria-hidden="true" />
            Version History &amp; Statutory Commencement Alignment
          </h2>
          <p className="text-xs leading-relaxed text-secondary-text">
            Previous notice versions remain preserved for audit accountability. Notice provisions
            align with India’s DPDP Act, 2023 and DPDP Rules, 2025 (G.S.R. 846(E) of 13 Nov 2025
            and Corrigendum G.S.R. 892(E)), distinguishing DPBI setup (13 Nov 2025), Consent
            Manager rules (13 Nov 2026, feature-flagged pending onboarding), and full Data Fiduciary
            rules commencing 13 May 2027.
          </p>
          {history.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {history.map((item) => {
                const isSelected = activeNotice?.version === item.version;
                return (
                  <button
                    key={item.version}
                    type="button"
                    onClick={() => setSelectedVersion(item.version)}
                    className={[
                      'min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
                      isSelected
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-outline bg-background text-on-surface hover:bg-surface',
                    ].join(' ')}
                  >
                    v{item.version} {item.isCurrent ? '(Current)' : ''}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
