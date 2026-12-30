import { useState } from 'react';
import { BarChart3, Calendar, FileDown, ShieldCheck } from 'lucide-react';
import { Badge } from '../components/ui/Badge.jsx';
import { DownloadButton } from '../components/ui/DownloadButton.jsx';
import { useAdminCollegesQuery } from '../features/admin/adminHooks.js';
import { documentApi } from '../features/documents/documentApi.js';
import { useAuth } from '../hooks/useAuth.js';

const REPORT_CATALOG = [
  {
    id: 'marketplace-summary',
    title: 'Marketplace Summary',
    description:
      'Active approved listings, pending approvals, purchase orders, rental bookings, and service orders for the selected scope.',
    testModeNotice: false,
  },
  {
    id: 'purchase-orders',
    title: 'Purchase Orders Report',
    description:
      'Immutable purchase order snapshot list across student sellers and Official College Store sales.',
    testModeNotice: true,
  },
  {
    id: 'rental-transactions',
    title: 'Rental Transactions Report',
    description:
      'Rental bookings with date windows, daily rental totals, and virtual refundable deposit ledger values.',
    testModeNotice: true,
  },
  {
    id: 'college-store-inventory',
    title: 'Official College Store Inventory',
    description:
      'Live stock quantities, reserved units, sold totals, and low-stock indicators for institution-owned inventory.',
    testModeNotice: false,
  },
  {
    id: 'moderation-activity',
    title: 'Moderation Activity Log',
    description:
      'Append-only administrative audit actions, target categories, and moderation reasons.',
    testModeNotice: false,
  },
  {
    id: 'financial-summary',
    title: 'Test Mode Financial Summary',
    description:
      'Simulated succeeded payments vs processed refunds. Clearly watermarked as academic Test Mode data.',
    testModeNotice: true,
  },
];

export function AdminReports() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const collegesQuery = useAdminCollegesQuery({ enabled: isSuperAdmin });
  const colleges = collegesQuery.data?.data?.colleges ?? [];

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [collegeId, setCollegeId] = useState('');

  const params = {
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(isSuperAdmin && collegeId ? { collegeId } : {}),
  };

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileDown className="h-5 w-5 text-primary" aria-hidden="true" />
            <h1 className="font-display text-2xl font-extrabold text-on-surface">
              Admin Download Center
            </h1>
          </div>
          <p className="text-sm text-secondary-text">
            Generate scoped PDF and formula-safe CSV reports directly from live MongoDB records.
            Financial reports carry the academic Test Mode watermark.
          </p>
        </div>
        <Badge variant="neutral">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {isSuperAdmin ? 'SUPER_ADMIN Scope' : 'Assigned College Scope'}
        </Badge>
      </div>

      <section className="cx-surface flex flex-wrap items-end gap-4 p-4 sm:p-5">
        <div className="space-y-1">
          <label htmlFor="report-from" className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            From Date (IST)
          </label>
          <input
            id="report-from"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="min-h-[40px] rounded-lg border border-outline bg-surface px-3 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="report-to" className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            To Date (IST)
          </label>
          <input
            id="report-to"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="min-h-[40px] rounded-lg border border-outline bg-surface px-3 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        {isSuperAdmin && (
          <div className="space-y-1">
            <label htmlFor="report-college" className="text-xs font-semibold text-on-surface">
              College Scope
            </label>
            <select
              id="report-college"
              value={collegeId}
              onChange={(e) => setCollegeId(e.target.value)}
              className="min-h-[40px] rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">All Campuses (Platform-Wide)</option>
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {(from || to || collegeId) && (
          <button
            type="button"
            onClick={() => {
              setFrom('');
              setTo('');
              setCollegeId('');
            }}
            className="min-h-[40px] px-2 text-xs font-semibold text-secondary-text hover:text-on-surface"
          >
            Reset Filters
          </button>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {REPORT_CATALOG.map((report) => (
          <article key={report.id} className="cx-surface flex flex-col justify-between gap-4 p-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
                  <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
                  {report.title}
                </h2>
                {report.testModeNotice && <Badge variant="neutral">Test Mode</Badge>}
              </div>
              <p className="text-xs leading-relaxed text-secondary-text">{report.description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-outline pt-3">
              <DownloadButton
                label="Download PDF"
                variant="primary"
                onDownload={() => documentApi.downloadAdminReportPdf(report.id, params)}
              />
              <DownloadButton
                label="Download CSV"
                variant="outline"
                onDownload={() => documentApi.downloadAdminReportCsv(report.id, params)}
              />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
