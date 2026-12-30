import { useMemo, useState } from 'react';
import { ChevronDown, HelpCircle, Mail, Search, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { useCurrentPrivacyNoticeQuery } from '../features/privacy/privacyHooks.js';
import { getConfiguredPrivacyContactEmail } from '../features/privacy/privacyLabels.js';

const HELP_TOPICS = [
  {
    id: 'buying',
    title: 'Buying Products',
    summary: 'How to discover and order used items from verified peers.',
    body: [
      'Browse student-listed second-hand books, calculators, accessories, and campus gear on Buy Products (/buy).',
      'Check condition labels, pickup location, and available stock before creating an order. Prices and item snapshots are locked on your Purchase Order once placed.',
      'After completing checkout, track progress inside My Marketplace & Orders and download your Order Summary PDF anytime.',
    ],
  },
  {
    id: 'selling',
    title: 'Selling Products',
    summary: 'Listing your used equipment for sale, rent, or both.',
    body: [
      'Verified students can post products via Sell / List Product (/sell). Upload clear photos (up to 5), pick the cover image using the reorder controls, and set realistic sale or rental pricing.',
      'Student listings pass college moderation before appearing publicly. You can review sales history, export gross-vs-refund CSV/PDF summaries, and update fulfillment status inside My Marketplace & Orders.',
    ],
  },
  {
    id: 'college-store',
    title: 'Official College Store',
    summary: 'New institution-owned products and authorized rentals.',
    body: [
      'Items marked Official Store are managed directly by authorized college administrators through the College Store inventory module.',
      'Stock quantities, reservations, and pickup counters are tracked per college so official store purchases remain strictly separated from peer-to-peer listings.',
    ],
  },
  {
    id: 'renting',
    title: 'Renting Products',
    summary: 'Date windows, exclusive end dates, and deposit holds.',
    body: [
      'CampusX rental dates use Asia/Kolkata (IST) with an exclusive end date [startDate, endDate). For example, renting from the 10th to the 12th counts as 2 rental days.',
      'Submit a rental request, wait for owner or store acceptance, then complete checkout to lock the dates and virtual refundable deposit ledger.',
    ],
  },
  {
    id: 'handover',
    title: 'QR Pickup & Return',
    summary: 'One-time QR codes and short manual fallback verification.',
    body: [
      'When your rental is CONFIRMED, open the Booking Handover screen to display or scan the live one-time pickup QR code (or short manual fallback code).',
      'For security, raw QR tokens and manual codes are never printed inside downloadable booking PDFs or shared URLs.',
    ],
  },
  {
    id: 'skills',
    title: 'CampusX Skills & Service Orders',
    summary: 'Ordering peer micro-services with private deliverable files.',
    body: [
      'Browse tutoring, design, coding, and campus services on CampusX Skills (/services). Submit clear requirements so the provider can accept.',
      'Deliverables are stored privately inside authenticated CampusX endpoints and are never exposed as public links in PDF summaries.',
    ],
  },
  {
    id: 'payments',
    title: 'Payments & Test Mode Notice',
    summary: 'Academic demonstration payment handling and refunds.',
    body: [
      'CampusX currently operates strictly in Razorpay TEST MODE / simulated academic demonstration mode. No real bank transfers, live card charges, or real bank payouts occur.',
      'Downloaded financial summaries carry an explicit academic demonstration watermark and are NOT tax invoices or settled payout statements.',
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy & Data Requests (DPDP)',
    summary: 'Consent controls, structured data export, and erasure requests.',
    body: [
      'Manage consents, submit access/correction/erasure requests, appoint a nominee, or raise grievances inside Privacy Center (/dashboard/privacy).',
      'Downloadable confirmation PDFs record request metadata only — use "Export My Data" for your full structured JSON personal data export.',
      'Recently viewed browsing history stays purely in session memory and is never persisted to localStorage or sessionStorage.',
    ],
  },
  {
    id: 'disputes',
    title: 'Disputes & Reporting',
    summary: 'How to flag suspicious listings or escalate handover issues.',
    body: [
      'Use the Report Listing button on any product detail page to alert college moderators about scams, prohibited items, or off-platform payment requests.',
      'For active rental deposit or return disagreements, open a dispute from your Booking Handover or Disputes page so administrators can review evidence.',
    ],
  },
];

export function HelpCenter() {
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState('buying');
  const noticeQuery = useCurrentPrivacyNoticeQuery();
  const privacyEmail = getConfiguredPrivacyContactEmail(
    noticeQuery.data?.data?.notice?.grievanceOfficer?.email
  );

  const filteredTopics = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return HELP_TOPICS;
    return HELP_TOPICS.filter(
      (topic) =>
        topic.title.toLowerCase().includes(clean) ||
        topic.summary.toLowerCase().includes(clean) ||
        topic.body.some((p) => p.toLowerCase().includes(clean))
    );
  }, [query]);

  return (
    <PageContainer className="cx-enter py-8 sm:py-12">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="cx-surface space-y-4 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="neutral">
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Help & Documentation
            </Badge>
            <Link
              to="/privacy"
              className="text-xs font-semibold text-on-surface underline-offset-2 hover:underline"
            >
              Read Privacy Notice
            </Link>
          </div>
          <h1 className="font-display text-2xl font-extrabold text-on-surface sm:text-3xl">
            CampusX Help Center
          </h1>
          <p className="max-w-2xl text-sm text-secondary-text">
            Quick guidance for buying, selling, renting, Official College Store pickup, QR
            handovers, CampusX Skills, Test Mode payments, and DPDP privacy rights.
          </p>

          <div className="relative max-w-lg">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-text"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search help topics (e.g., QR, refund, privacy)..."
              aria-label="Search help topics"
              className="min-h-[44px] w-full rounded-xl border border-outline bg-background pl-10 pr-10 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear help search"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-secondary-text hover:bg-surface-container-low hover:text-on-surface"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        <section className="space-y-3" aria-label="Help topics">
          {filteredTopics.length === 0 ? (
            <div className="cx-surface p-8 text-center text-sm text-secondary-text">
              No help topics match &ldquo;{query}&rdquo;. Try searching for &ldquo;QR&rdquo;,
              &ldquo;rental&rdquo;, or &ldquo;privacy&rdquo;.
            </div>
          ) : (
            filteredTopics.map((topic) => {
              const isOpen = openId === topic.id || Boolean(query.trim());
              return (
                <article key={topic.id} className="cx-surface overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen && !query.trim() ? null : topic.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <div className="min-w-0">
                      <h2 className="font-display text-sm font-bold text-on-surface sm:text-base">
                        {topic.title}
                      </h2>
                      <p className="mt-0.5 text-xs text-secondary-text">{topic.summary}</p>
                    </div>
                    <ChevronDown
                      className={[
                        'h-4 w-4 shrink-0 text-secondary-text transition-transform duration-200',
                        isOpen ? 'rotate-180' : '',
                      ].join(' ')}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="space-y-2.5 border-t border-outline bg-background px-5 py-4 text-sm leading-relaxed text-secondary-text">
                      {topic.body.map((paragraph, idx) => (
                        <p key={idx}>{paragraph}</p>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>

        <footer className="cx-surface flex flex-wrap items-start justify-between gap-4 p-5 text-xs text-secondary-text">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 font-semibold text-on-surface">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Privacy & Moderation Contact
            </p>
            {privacyEmail ? (
              <p className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Configured Privacy Contact:{' '}
                <a
                  href={`mailto:${privacyEmail}`}
                  className="font-semibold text-on-surface underline-offset-2 hover:underline"
                >
                  {privacyEmail}
                </a>
              </p>
            ) : (
              <p>
                A public privacy contact email is not configured on this environment. Authenticated
                students can submit requests and grievances directly via the Privacy Center.
              </p>
            )}
          </div>
          <Link
            to="/dashboard/privacy"
            className="inline-flex min-h-[36px] items-center rounded-lg border border-outline bg-surface px-3 font-semibold text-on-surface transition-colors hover:border-primary"
          >
            Open Privacy Center
          </Link>
        </footer>
      </div>
    </PageContainer>
  );
}
