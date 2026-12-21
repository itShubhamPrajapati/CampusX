import { useState } from 'react';
import {
  AlertTriangle,
  Database,
  FileWarning,
  Lock,
  Play,
  ShieldCheck,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Select } from '../components/ui/Select.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { Textarea } from '../components/ui/Textarea.jsx';
import {
  useAdminCreateIncidentMutation,
  useAdminPrivacyGrievancesQuery,
  useAdminPrivacyIncidentsQuery,
  useAdminPrivacyOverviewQuery,
  useAdminPrivacyRequestsQuery,
  useAdminPrivacyRetentionQuery,
  useAdminPrivacyVendorsQuery,
  useAdminReviewPrivacyRequestMutation,
  useAdminRunRetentionMutation,
  useAdminSetLegalHoldMutation,
  useAdminUpdateIncidentMutation,
  useAdminUpdatePrivacyGrievanceMutation,
} from '../features/privacy/privacyHooks.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatISTTimestamp } from '../utils/formatters.js';

const ADMIN_PRIVACY_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'requests', label: 'Requests & Legal Holds' },
  { id: 'grievances', label: 'Grievances' },
  { id: 'incidents', label: 'Breach Incidents (Rule 7)' },
  { id: 'retention', label: 'Retention & Jobs' },
  { id: 'vendors', label: 'Vendor Register' },
];

export function AdminPrivacy() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const perms = user?.privacyPermissions || {};
  const canOverview = isSuperAdmin || Object.values(perms).some(Boolean);
  const canManageRequests = isSuperAdmin || Boolean(perms.canManagePrivacyRequests);
  const canManageIncidents = isSuperAdmin || Boolean(perms.canManageIncidents);
  const canManageRetention = isSuperAdmin || Boolean(perms.canManageRetention);
  const canViewVendors = isSuperAdmin || Boolean(perms.canViewSensitivePrivacyData);

  const overviewQuery = useAdminPrivacyOverviewQuery(canOverview);
  const requestsQuery = useAdminPrivacyRequestsQuery({}, canManageRequests && activeTab === 'requests');
  const grievancesQuery = useAdminPrivacyGrievancesQuery({}, canManageRequests && activeTab === 'grievances');
  const incidentsQuery = useAdminPrivacyIncidentsQuery({}, canManageIncidents && activeTab === 'incidents');
  const retentionQuery = useAdminPrivacyRetentionQuery(canManageRetention && activeTab === 'retention');
  const vendorsQuery = useAdminPrivacyVendorsQuery(canViewVendors && activeTab === 'vendors');

  const reviewRequestMutation = useAdminReviewPrivacyRequestMutation();
  const updateGrievanceMutation = useAdminUpdatePrivacyGrievanceMutation();
  const createIncidentMutation = useAdminCreateIncidentMutation();
  const updateIncidentMutation = useAdminUpdateIncidentMutation();
  const runRetentionMutation = useAdminRunRetentionMutation();
  const legalHoldMutation = useAdminSetLegalHoldMutation();

  const [holdUserId, setHoldUserId] = useState('');
  const [holdReason, setHoldReason] = useState('');

  const [incTitle, setIncTitle] = useState('');
  const [incCategory, setIncCategory] = useState('UNAUTHORIZED_ACCESS');
  const [incSeverity, setIncSeverity] = useState('HIGH');
  const [incImpact, setIncImpact] = useState('');
  const [incSystems, setIncSystems] = useState('Express API, MongoDB Atlas');

  if (!canOverview) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={Lock}
          title="Privacy Governance Permission Required"
          description="Under DPDP least-privilege access control, administrator accounts require explicit privacyPermissions assigned by a SUPER_ADMIN before inspecting privacy requests, incidents, retention jobs, or the vendor register."
        />
      </div>
    );
  }

  if (overviewQuery.isLoading) {
    return <Spinner fullHeight label="Loading DPDP Privacy Governance Console..." />;
  }

  if (overviewQuery.isError) {
    return (
      <div className="mx-auto max-w-2xl">
        <ErrorState
          title="Could Not Load Privacy Governance"
          message={overviewQuery.error?.message}
          onRetry={() => overviewQuery.refetch()}
        />
      </div>
    );
  }

  const overview = overviewQuery.data?.data;
  const metrics = overview?.metrics || {};
  const features = overview?.features;

  async function handleReviewRequest(request, action) {
    try {
      const payload =
        action === 'EXECUTE_ERASURE'
          ? {
              assignToSelf: true,
              identityVerified: true,
              executeErasure: true,
              actionNote: 'Executed via Admin Privacy Console',
            }
          : action === 'COMPLETE'
            ? {
                assignToSelf: true,
                status: 'COMPLETED',
                responseSummary: 'Verified and completed under DPDP workflow.',
                closureReason: 'Fulfilled',
              }
            : {
                assignToSelf: true,
                status: 'REJECTED',
                closureReason: 'Insufficient basis or invalid scope',
              };
      const res = await reviewRequestMutation.mutateAsync({ id: request.id, payload });
      toast.success(res?.message || 'Request updated.');
    } catch (error) {
      toast.error(error?.message || 'Unable to update request.');
    }
  }

  async function handleUpdateGrievance(grievance, nextStatus) {
    try {
      await updateGrievanceMutation.mutateAsync({
        id: grievance.id,
        payload: {
          assignToSelf: true,
          status: nextStatus,
          resolutionSummary:
            nextStatus === 'RESOLVED'
              ? 'Reviewed and resolved by Privacy & Grievance Officer.'
              : undefined,
          closureReason: nextStatus === 'CLOSED' ? 'Closed after resolution' : undefined,
        },
      });
      toast.success(`Grievance ${grievance.grievanceNumber} marked ${nextStatus}.`);
    } catch (error) {
      toast.error(error?.message || 'Unable to update grievance.');
    }
  }

  async function handleCreateIncident(event) {
    event.preventDefault();
    try {
      await createIncidentMutation.mutateAsync({
        title: incTitle.trim(),
        category: incCategory,
        severity: incSeverity,
        impactAssessment: incImpact.trim(),
        affectedSystems: incSystems
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        dataCategoriesInvolved: ['Student Account Metadata'],
      });
      setIncTitle('');
      setIncImpact('');
      toast.success('Breach incident recorded; manual notification review pending.');
    } catch (error) {
      toast.error(error?.message || 'Unable to log breach incident.');
    }
  }

  async function handleApproveIncidentDispatch(incident) {
    try {
      await updateIncidentMutation.mutateAsync({
        id: incident.id,
        payload: {
          notificationDecision: {
            notifyDpbi: true,
            notifyPrincipals: true,
            decisionStatus: 'APPROVED_FOR_MANUAL_DISPATCH',
            decisionRationale: 'Approved by authorized Privacy Lead under DPDP Rule 7 review.',
          },
          status: 'CONTAINING',
          note: 'Notification approved for manual dispatch; zero automatic blast performed.',
        },
      });
      toast.success('Notification decision approved for manual dispatch.');
    } catch (error) {
      toast.error(error?.message || 'Unable to approve dispatch.');
    }
  }

  async function handleRunRetention(dryRun) {
    try {
      const res = await runRetentionMutation.mutateAsync({ dryRun });
      toast.success(res?.message || 'Retention evaluation finished.');
    } catch (error) {
      toast.error(error?.message || 'Retention run failed.');
    }
  }

  async function handleToggleLegalHold(active) {
    if (!holdUserId.trim()) {
      toast.error('Enter a valid User ID.');
      return;
    }
    try {
      await legalHoldMutation.mutateAsync({
        userId: holdUserId.trim(),
        payload: { active, reason: holdReason.trim() || 'Privacy investigation hold' },
      });
      toast.success(active ? 'Legal hold placed on user.' : 'Legal hold released.');
    } catch (error) {
      toast.error(error?.message || 'Unable to update legal hold.');
    }
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">DPDP Governance Console</Badge>
            <Badge variant="neutral">Notice v{overview?.currentNoticeVersion || '1.0.0'}</Badge>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-on-surface">
            Privacy, Retention &amp; Incident Compliance
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Least-privilege governance for Data Principal rights, Rule 14 grievances, Rule 7 breach
            incidents, Rule 6(1)(e) retention schedules, and third-party processors.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="cx-surface p-4">
          <p className="text-xs text-secondary-text">Pending Rights Requests</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-on-surface">
            {metrics.pendingRequestsCount ?? 0}
          </p>
        </div>
        <div className="cx-surface p-4">
          <p className="text-xs text-secondary-text">Open Grievances</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-on-surface">
            {metrics.openGrievancesCount ?? 0}
          </p>
        </div>
        <div className="cx-surface p-4">
          <p className="text-xs text-secondary-text">Open Breach Incidents</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-on-surface">
            {metrics.openIncidentsCount ?? 0}
          </p>
        </div>
        <div className="cx-surface p-4">
          <p className="text-xs text-secondary-text">Vendors Pending DPA Review</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-on-surface">
            {metrics.vendorPendingReviewCount ?? 0}
          </p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Admin Privacy sections"
        className="flex flex-wrap gap-2 border-b border-outline pb-3"
      >
        {ADMIN_PRIVACY_TABS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={[
              'min-h-[38px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              activeTab === tab.id
                ? 'bg-primary text-on-primary'
                : 'border border-outline bg-surface text-on-surface hover:bg-background',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="cx-surface space-y-2.5 p-5 text-xs">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Feature Flags &amp; Commencement Gates
            </h2>
            <p className="text-secondary-text">
              Under-18 Children Mode: <strong>{String(features?.childrenModeEnabled)}</strong> |
              Under-18 Signup: <strong>{String(features?.allowUnder18Registration)}</strong>
            </p>
            <p className="text-secondary-text">
              Consent Manager (Rule 4 — 13 Nov 2026):{' '}
              <strong>{String(features?.consentManagerIntegrationEnabled)}</strong>
            </p>
            <p className="text-secondary-text">
              Eighth Schedule Regional Language UI:{' '}
              <strong>{String(features?.regionalLanguageUiEnabled)}</strong>
            </p>
            <p className="text-secondary-text">
              Active Consents: <strong>{metrics.activeConsentsCount ?? 0}</strong> • Re-consent
              Pending: <strong>{metrics.reconsentRequiredCount ?? 0}</strong> • Legal Hold Users:{' '}
              <strong>{metrics.legalHoldUsersCount ?? 0}</strong>
            </p>
          </div>

          <div className="cx-surface space-y-2.5 p-5 text-xs">
            <h2 className="font-display text-base font-bold text-on-surface">
              Configured Statutory Deadlines
            </h2>
            <p className="text-secondary-text">
              Grievance SLA (Rule 14 max 90d):{' '}
              <strong>{features?.configuredDeadlines?.grievanceSlaDays ?? 30} days</strong>
            </p>
            <p className="text-secondary-text">
              Data Rights SLA:{' '}
              <strong>{features?.configuredDeadlines?.rightsSlaDays ?? 30} days</strong>
            </p>
            <p className="text-secondary-text">
              Breach Detailed Report Window (Rule 7):{' '}
              <strong>{features?.configuredDeadlines?.breachDpbiHours ?? 72} hours</strong>
            </p>
            <p className="text-secondary-text">
              Security Log Floor (Rule 6(1)(e)):{' '}
              <strong>{features?.configuredDeadlines?.securityLogRetentionDays ?? 365} days</strong>
            </p>
          </div>
        </div>
      )}

      {activeTab === 'requests' && (
        <div className="space-y-6">
          {!canManageRequests ? (
            <EmptyState
              icon={Lock}
              title="Missing canManagePrivacyRequests permission"
              description="Ask a SUPER_ADMIN to grant privacy request management access."
            />
          ) : (
            <>
              <div className="cx-surface space-y-3 p-5">
                <h2 className="font-display text-base font-bold text-on-surface">
                  Legal Hold Controls (Overrides Automatic Erasure)
                </h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    value={holdUserId}
                    onChange={(e) => setHoldUserId(e.target.value)}
                    placeholder="Target User ObjectId"
                    aria-label="Target User ID for legal hold"
                  />
                  <Input
                    value={holdReason}
                    onChange={(e) => setHoldReason(e.target.value)}
                    placeholder="Reason for hold"
                    aria-label="Legal hold reason"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      isLoading={legalHoldMutation.isPending}
                      onClick={() => handleToggleLegalHold(true)}
                    >
                      Place Hold
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={legalHoldMutation.isPending}
                      onClick={() => handleToggleLegalHold(false)}
                    >
                      Release
                    </Button>
                  </div>
                </div>
              </div>

              {requestsQuery.isLoading ? (
                <Spinner label="Loading privacy requests..." />
              ) : (requestsQuery.data?.data?.requests || []).length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No Data Principal requests yet"
                  description="Student access, correction, erasure, and deletion requests appear here."
                />
              ) : (
                <div className="space-y-3">
                  {(requestsQuery.data?.data?.requests || []).map((r) => (
                    <div key={r.id} className="cx-surface space-y-2 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-on-surface">
                          {r.requestNumber} • {r.requestType}
                        </span>
                        <Badge variant="neutral">{r.status}</Badge>
                      </div>
                      <p className="text-secondary-text">
                        Student: <strong className="text-on-surface">{r.user?.fullName || r.userId}</strong> •
                        Due: {formatISTTimestamp(r.dueAt)}
                      </p>
                      {r.responseSummary && <p className="text-secondary-text">{r.responseSummary}</p>}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {['ERASURE', 'ACCOUNT_DELETION'].includes(r.requestType) &&
                          r.status !== 'COMPLETED' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              isLoading={reviewRequestMutation.isPending}
                              onClick={() => handleReviewRequest(r, 'EXECUTE_ERASURE')}
                            >
                              Execute Erasure / Anonymize
                            </Button>
                          )}
                        {r.status !== 'COMPLETED' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            isLoading={reviewRequestMutation.isPending}
                            onClick={() => handleReviewRequest(r, 'COMPLETE')}
                          >
                            Mark Completed
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'grievances' && (
        <div className="space-y-3">
          {!canManageRequests ? (
            <EmptyState
              icon={Lock}
              title="Missing canManagePrivacyRequests permission"
              description="Explicit permission is required to view and resolve student privacy grievances."
            />
          ) : grievancesQuery.isLoading ? (
            <Spinner label="Loading grievances..." />
          ) : (grievancesQuery.data?.data?.grievances || []).length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="No privacy grievances queued"
              description="Student DPDP Section 13 grievances appear here."
            />
          ) : (
            (grievancesQuery.data?.data?.grievances || []).map((g) => (
              <div key={g.id} className="cx-surface space-y-2 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-on-surface">
                    {g.grievanceNumber} • {g.category}
                  </span>
                  <Badge variant="neutral">{g.status}</Badge>
                </div>
                <p className="font-semibold text-on-surface">{g.subject}</p>
                <p className="text-secondary-text">{g.description}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {g.status === 'OPEN' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={updateGrievanceMutation.isPending}
                      onClick={() => handleUpdateGrievance(g, 'ACKNOWLEDGED')}
                    >
                      Acknowledge
                    </Button>
                  )}
                  {!['RESOLVED', 'CLOSED'].includes(g.status) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      isLoading={updateGrievanceMutation.isPending}
                      onClick={() => handleUpdateGrievance(g, 'RESOLVED')}
                    >
                      Resolve
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'incidents' && (
        <div className="space-y-6">
          {!canManageIncidents ? (
            <EmptyState
              icon={Lock}
              title="Missing canManageIncidents permission"
              description="Explicit incident permission is required to log or inspect personal data breaches."
            />
          ) : (
            <>
              <form onSubmit={handleCreateIncident} className="cx-surface space-y-4 p-5">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
                  <FileWarning className="h-4 w-4 text-primary" aria-hidden="true" />
                  Log Personal Data Breach Incident (DPDP Rule 7)
                </h2>
                <p className="text-xs text-secondary-text">
                  Logging an incident starts the 72-hour DPBI detailed report clock. External
                  notifications are never dispatched automatically without explicit officer approval.
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField label="Incident Title" htmlFor="inc-title" required>
                    <Input
                      id="inc-title"
                      required
                      minLength={5}
                      value={incTitle}
                      onChange={(e) => setIncTitle(e.target.value)}
                      placeholder="Short incident title"
                    />
                  </FormField>
                  <FormField label="Category" htmlFor="inc-cat" required>
                    <Select
                      id="inc-cat"
                      value={incCategory}
                      onChange={(e) => setIncCategory(e.target.value)}
                    >
                      <option value="UNAUTHORIZED_ACCESS">Unauthorized Access</option>
                      <option value="CREDENTIAL_COMPROMISE">Credential Compromise</option>
                      <option value="CROSS_COLLEGE_EXPOSURE">Cross-College Exposure</option>
                      <option value="STORAGE_MISCONFIGURATION">Storage Misconfiguration</option>
                      <option value="VENDOR_BREACH">Vendor / Processor Breach</option>
                      <option value="ACCIDENTAL_DISCLOSURE">Accidental Disclosure</option>
                      <option value="OTHER">Other</option>
                    </Select>
                  </FormField>
                  <FormField label="Severity" htmlFor="inc-sev" required>
                    <Select
                      id="inc-sev"
                      value={incSeverity}
                      onChange={(e) => setIncSeverity(e.target.value)}
                    >
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="CRITICAL">CRITICAL</option>
                    </Select>
                  </FormField>
                </div>
                <FormField label="Affected Systems (comma-separated)" htmlFor="inc-sys">
                  <Input
                    id="inc-sys"
                    value={incSystems}
                    onChange={(e) => setIncSystems(e.target.value)}
                  />
                </FormField>
                <FormField label="Impact Assessment" htmlFor="inc-impact" required>
                  <Textarea
                    id="inc-impact"
                    rows={3}
                    required
                    minLength={10}
                    value={incImpact}
                    onChange={(e) => setIncImpact(e.target.value)}
                    placeholder="Describe scope, affected data categories, and immediate containment taken."
                  />
                </FormField>
                <Button type="submit" variant="primary" size="sm" isLoading={createIncidentMutation.isPending}>
                  Create Breach Incident
                </Button>
              </form>

              {incidentsQuery.isLoading ? (
                <Spinner label="Loading incidents..." />
              ) : (
                <div className="space-y-3">
                  {(incidentsQuery.data?.data?.incidents || []).map((inc) => (
                    <div key={inc.id} className="cx-surface space-y-2 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-on-surface">
                          {inc.incidentNumber} • {inc.severity} • {inc.category}
                        </span>
                        <Badge variant="neutral">{inc.status}</Badge>
                      </div>
                      <p className="font-semibold text-on-surface">{inc.title}</p>
                      <p className="text-secondary-text">{inc.impactAssessment}</p>
                      <p className="tabular-nums text-secondary-text">
                        DPBI Detailed Report Due (72h):{' '}
                        <strong>{formatISTTimestamp(inc.dpbiDetailedDueAt)}</strong> • Decision:{' '}
                        <strong>{inc.notificationDecision?.decisionStatus}</strong>
                      </p>
                      {inc.notificationDecision?.decisionStatus === 'PENDING_REVIEW' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          isLoading={updateIncidentMutation.isPending}
                          onClick={() => handleApproveIncidentDispatch(inc)}
                        >
                          Approve Manual Notification Dispatch
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'retention' && (
        <div className="space-y-6">
          {!canManageRetention ? (
            <EmptyState
              icon={Lock}
              title="Missing canManageRetention permission"
              description="Explicit retention permission is required to view or run deletion jobs."
            />
          ) : retentionQuery.isLoading ? (
            <Spinner label="Loading retention schedule..." />
          ) : (
            <>
              <div className="cx-surface flex flex-wrap items-center justify-between gap-3 p-5">
                <div className="text-xs text-secondary-text">
                  <p className="font-display text-sm font-bold text-on-surface">
                    Run Idempotent Retention Evaluation
                  </p>
                  <p>
                    Respects active legal holds and DPDP Rule 6(1)(e) 365-day minimum AuditLog
                    preservation.
                  </p>
                </div>
                {isSuperAdmin ? (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={runRetentionMutation.isPending}
                      onClick={() => handleRunRetention(true)}
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      Dry Run
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      isLoading={runRetentionMutation.isPending}
                      onClick={() => handleRunRetention(false)}
                    >
                      Execute Retention Purge
                    </Button>
                  </div>
                ) : (
                  <Badge variant="neutral">Platform-wide execution: SUPER_ADMIN only</Badge>
                )}
              </div>

              <div className="space-y-3">
                {(retentionQuery.data?.data?.policies || []).map((pol) => (
                  <div key={pol.categoryKey} className="cx-surface space-y-1 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-on-surface">
                        {pol.displayName} (<code className="font-mono">{pol.categoryKey}</code>)
                      </span>
                      <Badge variant="neutral">
                        {pol.retentionDays}d (Min {pol.legalMinimumDays}d) • {pol.actionOnExpiry}
                      </Badge>
                    </div>
                    <p className="text-secondary-text">{pol.statutoryBasis}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'vendors' && (
        <div className="space-y-4">
          {!canViewVendors ? (
            <EmptyState
              icon={Lock}
              title="Missing canViewSensitivePrivacyData permission"
              description="Explicit privacy view permission is required to inspect the processor register."
            />
          ) : vendorsQuery.isLoading ? (
            <Spinner label="Loading third-party processor register..." />
          ) : (
            <div className="space-y-3">
              {(vendorsQuery.data?.data?.vendors || []).map((v) => (
                <div key={v.vendorKey} className="cx-surface space-y-1.5 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-display text-sm font-bold text-on-surface">
                      <Database className="h-4 w-4 text-primary" aria-hidden="true" />
                      {v.name} ({v.category})
                    </span>
                    <div className="flex gap-1.5">
                      <Badge variant="neutral">{v.reviewStatus}</Badge>
                      <Badge variant="neutral">DPA: {v.dpaStatus}</Badge>
                    </div>
                  </div>
                  <p className="text-secondary-text">
                    <strong>Data Shared:</strong> {v.dataCategoriesShared.join(', ')}
                  </p>
                  <p className="text-secondary-text">
                    <strong>Retention &amp; Deletion:</strong> {v.retentionResponsibility} (SLA{' '}
                    {v.deletionSlaDays}d)
                  </p>
                  <p className="text-secondary-text">
                    <strong>Region / Notes:</strong> {v.hostingRegion}{' '}
                    {v.crossBorderNotes ? `— ${v.crossBorderNotes}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
