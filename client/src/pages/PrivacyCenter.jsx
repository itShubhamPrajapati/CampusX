import { useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileCheck2,
  History,
  MessageSquareWarning,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { DownloadButton } from '../components/ui/DownloadButton.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { Select } from '../components/ui/Select.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { Textarea } from '../components/ui/Textarea.jsx';
import { documentApi } from '../features/documents/documentApi.js';
import { privacyApi } from '../features/privacy/privacyApi.js';
import {
  useCreateGrievanceMutation,
  useCreatePrivacyRequestMutation,
  usePrivacyNoticeHistoryQuery,
  usePrivacyOverviewQuery,
  useRevokeNominationMutation,
  useSaveConsentsMutation,
  useSubmitAccountDeletionMutation,
  useUpsertNominationMutation,
  useWithdrawConsentMutation,
} from '../features/privacy/privacyHooks.js';
import {
  formatAgeVerificationLabel,
  getConfiguredPrivacyContactEmail,
  getPrivacyStatusGuidance,
} from '../features/privacy/privacyLabels.js';
import { formatISTTimestamp } from '../utils/formatters.js';

const TAB_GROUPS = [
  {
    label: 'Overview & Consents',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'consents', label: 'Consents' },
    ],
  },
  {
    label: 'Data Rights',
    tabs: [
      { id: 'rights', label: 'Access & Correction' },
      { id: 'deletion', label: 'Erasure & Deletion' },
      { id: 'nomination', label: 'Nomination (Sec 14)' },
    ],
  },
  {
    label: 'Requests & Notices',
    tabs: [
      { id: 'grievances', label: 'Grievances' },
      { id: 'history', label: 'History & Notices' },
    ],
  },
];

const GRIEVANCE_CATEGORY_OPTIONS = [
  { value: 'CONSENT_ISSUE', label: 'Consent or Withdrawal Issue' },
  { value: 'NOTICE_CLARITY', label: 'Privacy Notice Clarity' },
  { value: 'UNAUTHORIZED_PROCESSING', label: 'Unauthorized Data Processing' },
  { value: 'RIGHTS_DELAY', label: 'Data Rights Request Delay' },
  { value: 'DATA_ACCURACY', label: 'Data Accuracy / Correction Issue' },
  { value: 'BREACH_CONCERN', label: 'Personal Data Breach Concern' },
  { value: 'CHILD_DATA_CONCERN', label: 'Under-18 / Parental Consent Concern' },
  { value: 'OTHER', label: 'Other Privacy Concern' },
];

export function PrivacyCenter() {
  const [activeTab, setActiveTab] = useState('overview');
  const overviewQuery = usePrivacyOverviewQuery();
  const historyQuery = usePrivacyNoticeHistoryQuery();

  const saveConsentsMutation = useSaveConsentsMutation();
  const withdrawConsentMutation = useWithdrawConsentMutation();
  const createRequestMutation = useCreatePrivacyRequestMutation();
  const accountDeletionMutation = useSubmitAccountDeletionMutation();
  const upsertNominationMutation = useUpsertNominationMutation();
  const revokeNominationMutation = useRevokeNominationMutation();
  const createGrievanceMutation = useCreateGrievanceMutation();

  const [isExporting, setIsExporting] = useState(false);
  const [correctionName, setCorrectionName] = useState('');
  const [correctionDepartment, setCorrectionDepartment] = useState('');
  const [correctionNote, setCorrectionNote] = useState('');

  const [erasureReason, setErasureReason] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [confirmDeleteChecked, setConfirmDeleteChecked] = useState(false);

  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelationship, setNomineeRelationship] = useState('');
  const [nomineeContactEmail, setNomineeContactEmail] = useState('');
  const [nomineeConfirmed, setNomineeConfirmed] = useState(false);

  const [grievanceCategory, setGrievanceCategory] = useState('CONSENT_ISSUE');
  const [grievanceSubject, setGrievanceSubject] = useState('');
  const [grievanceDescription, setGrievanceDescription] = useState('');

  if (overviewQuery.isLoading) {
    return <Spinner fullHeight label="Loading Privacy Center..." />;
  }

  if (overviewQuery.isError) {
    return (
      <div className="mx-auto max-w-2xl">
        <ErrorState
          title="Could Not Load Privacy Center"
          message={overviewQuery.error?.message}
          onRetry={() => overviewQuery.refetch()}
        />
      </div>
    );
  }

  const data = overviewQuery.data?.data;
  const user = data?.user;
  const notice = data?.notice;
  const features = data?.features;
  const consents = data?.consents || [];
  const nomination = data?.nomination;
  const erasureEligibility = data?.erasureEligibility;
  const requests = data?.recentRequests || [];
  const grievances = data?.recentGrievances || [];
  const noticeHistory = historyQuery.data?.data?.notices || [];

  const needsReconsentList = consents.filter((c) => c.needsReconsent);

  async function handleConsentToggle(purpose) {
    const currentlyGranted = purpose.status === 'GRANTED';
    try {
      if (currentlyGranted) {
        await withdrawConsentMutation.mutateAsync({
          purposeKey: purpose.purposeKey,
          reason: 'Withdrawn by student from Privacy Center',
        });
        toast.success(`Consent withdrawn for ${purpose.title}.`);
      } else {
        await saveConsentsMutation.mutateAsync({
          noticeVersion: notice?.version,
          collectionMethod: purpose.needsReconsent ? 'RECONSENT_MODAL' : 'PRIVACY_CENTER',
          choices: [{ purposeKey: purpose.purposeKey, granted: true }],
        });
        toast.success(`Consent recorded for ${purpose.title}.`);
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to update consent preference.');
    }
  }

  async function handleDownloadExport() {
    setIsExporting(true);
    try {
      const res = await privacyApi.exportPersonalData();
      const exportPayload = res?.data?.exportData || res?.data;
      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `campusx-dpdp-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success('Personal data export downloaded.');
      overviewQuery.refetch();
    } catch (error) {
      toast.error(error?.message || 'Unable to export personal data.');
    } finally {
      setIsExporting(false);
    }
  }

  async function handleLogAccessRequest() {
    try {
      await createRequestMutation.mutateAsync({
        requestType: 'ACCESS',
        details: { note: 'Requested DPDP Section 11 personal data summary' },
      });
      toast.success('Access request logged in your privacy history.');
    } catch (error) {
      toast.error(error?.message || 'Unable to submit access request.');
    }
  }

  async function handleSubmitCorrection(event) {
    event.preventDefault();
    try {
      await createRequestMutation.mutateAsync({
        requestType: 'CORRECTION',
        applyImmediately: true,
        details: {
          ...(correctionName.trim() ? { fullName: correctionName.trim() } : {}),
          ...(correctionDepartment.trim() ? { department: correctionDepartment.trim() } : {}),
          ...(correctionNote.trim() ? { note: correctionNote.trim() } : {}),
        },
      });
      setCorrectionName('');
      setCorrectionDepartment('');
      setCorrectionNote('');
      toast.success('Data correction request processed and logged.');
    } catch (error) {
      toast.error(error?.message || 'Unable to process correction request.');
    }
  }

  async function handleSubmitErasureRequest(event) {
    event.preventDefault();
    try {
      await createRequestMutation.mutateAsync({
        requestType: 'ERASURE',
        details: { reason: erasureReason.trim() || 'Student requested partial erasure' },
      });
      setErasureReason('');
      toast.success('Erasure request submitted for review.');
    } catch (error) {
      toast.error(error?.message || 'Unable to submit erasure request.');
    }
  }

  async function handleConfirmAccountDeletion() {
    try {
      const res = await accountDeletionMutation.mutateAsync({
        confirmDeletion: true,
        reason: deleteReason.trim(),
      });
      setShowDeleteModal(false);
      setConfirmDeleteChecked(false);
      setDeleteReason('');
      toast.success(res?.message || 'Account deletion request recorded.');
    } catch (error) {
      toast.error(error?.message || 'Unable to submit account deletion.');
    }
  }

  async function handleSaveNomination(event) {
    event.preventDefault();
    try {
      await upsertNominationMutation.mutateAsync({
        nomineeName: nomineeName.trim(),
        nomineeRelationship: nomineeRelationship.trim(),
        nomineeContactEmail: nomineeContactEmail.trim(),
        consentConfirmedByPrincipal: nomineeConfirmed,
      });
      toast.success('DPDP Section 14 nominee saved.');
      setNomineeConfirmed(false);
    } catch (error) {
      toast.error(error?.message || 'Unable to save nominee.');
    }
  }

  async function handleRevokeNomination() {
    try {
      await revokeNominationMutation.mutateAsync();
      toast.success('Nomination revoked.');
    } catch (error) {
      toast.error(error?.message || 'Unable to revoke nomination.');
    }
  }

  async function handleCreateGrievance(event) {
    event.preventDefault();
    try {
      await createGrievanceMutation.mutateAsync({
        category: grievanceCategory,
        subject: grievanceSubject.trim(),
        description: grievanceDescription.trim(),
      });
      setGrievanceSubject('');
      setGrievanceDescription('');
      toast.success('Privacy grievance submitted.');
    } catch (error) {
      toast.error(error?.message || 'Unable to submit grievance.');
    }
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">DPDP Act 2023 &amp; Rules 2025 Center</Badge>
            <Badge variant="neutral">Notice v{notice?.version || '1.0.0'}</Badge>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-on-surface">
            Student Privacy &amp; Data Rights Center
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Manage purpose-specific consents, download personal data, request corrections or erasure,
            nominate a representative, and submit privacy grievances.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button as={Link} to="/privacy" variant="outline" size="sm">
            View Full Notice
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={isExporting}
            onClick={handleDownloadExport}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export My Data
          </Button>
        </div>
      </div>

      {needsReconsentList.length > 0 && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-outline bg-background p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5 text-xs text-on-surface">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Notice updated to <strong>v{notice?.version}</strong>. Please review and confirm{' '}
              {needsReconsentList.length} purpose consent(s) under the Consents tab.
            </span>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => setActiveTab('consents')}>
            Review Consents
          </Button>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Privacy Center sections"
        className="grid gap-3 border-b border-outline pb-4 md:grid-cols-3"
      >
        {TAB_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
              {group.label}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {group.tabs.map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={[
                    'min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    activeTab === tab.id
                      ? 'bg-primary text-on-primary'
                      : 'border border-outline bg-surface text-on-surface hover:bg-background',
                  ].join(' ')}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="cx-surface space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
              <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
              Account Privacy Snapshot
            </h2>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-secondary-text">Account Deletion Status</dt>
                <dd className="font-semibold text-on-surface">
                  {user?.privacyPreferences?.deletionStatus || 'ACTIVE'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-secondary-text">Legal Hold Active</dt>
                <dd className="font-semibold text-on-surface">
                  {user?.privacyPreferences?.legalHoldActive ? 'Yes (Protected)' : 'No'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-secondary-text">Age Declaration</dt>
                <dd className="font-semibold text-on-surface">
                  {formatAgeVerificationLabel(user?.ageDeclaration?.ageVerificationStatus)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-secondary-text">Grievance Officer</dt>
                <dd className="text-right text-on-surface">
                  {getConfiguredPrivacyContactEmail(notice?.dataFiduciaryContact?.email) ? (
                    <span className="font-mono">
                      {getConfiguredPrivacyContactEmail(notice?.dataFiduciaryContact?.email)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveTab('grievances')}
                      className="font-semibold underline underline-offset-2 hover:text-primary"
                    >
                      Not configured — use Grievances tab
                    </button>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <div className="cx-surface space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
              <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Under-18 Children&apos;s Data Policy (Section 9)
            </h2>
            <p className="text-xs leading-relaxed text-secondary-text">
              DPDP Section 2(f) defines a child as any person under 18. College email verification
              alone does not prove age 18+. Behavioral monitoring, tracking, and targeted advertising
              for children are strictly disabled across CampusX.
            </p>
            <p className="text-xs text-secondary-text">
              <strong className="text-on-surface">Feature Status:</strong>{' '}
              {features?.childrenModeEnabled
                ? 'Under-18 verifiable parental consent workflow is enabled for review.'
                : 'Under-18 parental consent enrollment is currently paused pending legal review. Existing under-18 privacy protections remain active.'}
            </p>
          </div>
        </div>
      )}

      {activeTab === 'consents' && (
        <div className="space-y-4">
          <div className="cx-surface p-5">
            <p className="text-xs leading-relaxed text-secondary-text">
              Consents are purpose-specific and stored on the server with full event timestamps.
              Withdrawing an optional consent takes effect immediately with zero penalty to core
              verified access. Mandatory security safeguards (DPDP Rule 6(1)(e)) and statutory
              financial records cannot be opted out while holding an account.
            </p>
          </div>

          {consents.map((purpose) => {
            const isGranted = purpose.status === 'GRANTED';
            return (
              <div key={purpose.purposeKey} className="cx-surface space-y-3 p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-on-surface">
                        {purpose.title}
                      </h3>
                      <Badge variant="neutral">{purpose.status}</Badge>
                      {purpose.needsReconsent && <Badge variant="neutral">Re-consent needed</Badge>}
                    </div>
                    <p className="text-xs text-secondary-text">{purpose.description}</p>
                    <p className="text-xs text-secondary-text">
                      <strong className="text-on-surface">Lawful basis:</strong>{' '}
                      {purpose.legalBasis}
                    </p>
                    {purpose.withdrawalImpact && (
                      <p className="text-xs text-secondary-text">
                        <strong className="text-on-surface">Impact:</strong>{' '}
                        {purpose.withdrawalImpact}
                      </p>
                    )}
                    {purpose.record?.updatedAt && (
                      <p className="text-[11px] tabular-nums text-secondary-text">
                        Last updated: {formatISTTimestamp(purpose.record.updatedAt)} (Notice v
                        {purpose.record.noticeVersion})
                      </p>
                    )}
                  </div>

                  {purpose.withdrawable ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={isGranted ? 'outline' : 'primary'}
                      isLoading={
                        saveConsentsMutation.isPending || withdrawConsentMutation.isPending
                      }
                      onClick={() => handleConsentToggle(purpose)}
                    >
                      {isGranted
                        ? 'Withdraw Consent'
                        : purpose.needsReconsent
                          ? 'Re-consent Now'
                          : 'Grant Consent'}
                    </Button>
                  ) : (
                    <Badge variant="neutral">Mandatory Legal / Safety Basis</Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'rights' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="cx-surface space-y-4 p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
              <FileCheck2 className="h-4 w-4 text-primary" aria-hidden="true" />
              Section 11 — Personal Data Access &amp; Processor Summary
            </h2>
            <p className="text-xs leading-relaxed text-secondary-text">
              Download a machine-readable JSON summary of your CampusX profile, consents, listings,
              bookings, orders, virtual deposit holds, authored messages, and third-party
              processors holding your data. Password hashes, OTPs, and other students&apos; private
              data are strictly excluded.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={isExporting}
                onClick={handleDownloadExport}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download JSON Export
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={createRequestMutation.isPending}
                onClick={handleLogAccessRequest}
              >
                Log Formal Access Request
              </Button>
            </div>
          </div>

          <form onSubmit={handleSubmitCorrection} className="cx-surface space-y-4 p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-on-surface">
              Section 12 — Correction &amp; Updating Request
            </h2>
            <FormField label="Corrected Full Name (optional)" htmlFor="dpdp-corr-name">
              <Input
                id="dpdp-corr-name"
                value={correctionName}
                onChange={(e) => setCorrectionName(e.target.value)}
                placeholder={user?.fullName || 'Enter corrected name'}
              />
            </FormField>
            <FormField label="Corrected Department (optional)" htmlFor="dpdp-corr-dept">
              <Input
                id="dpdp-corr-dept"
                value={correctionDepartment}
                onChange={(e) => setCorrectionDepartment(e.target.value)}
                placeholder={user?.department || 'e.g. BSc Computer Science'}
              />
            </FormField>
            <FormField label="Correction Note (optional)" htmlFor="dpdp-corr-note">
              <Textarea
                id="dpdp-corr-note"
                rows={2}
                value={correctionNote}
                onChange={(e) => setCorrectionNote(e.target.value)}
                placeholder="Explain inaccurate or outdated fields to update."
              />
            </FormField>
            <Button type="submit" variant="primary" size="sm" isLoading={createRequestMutation.isPending}>
              Submit &amp; Apply Correction
            </Button>
          </form>
        </div>
      )}

      {activeTab === 'deletion' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleSubmitErasureRequest} className="cx-surface space-y-4 p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-on-surface">
              Section 12 — Selective Data Erasure Request
            </h2>
            <p className="text-xs leading-relaxed text-secondary-text">
              Request erasure of non-mandatory data when the original purpose is fulfilled. Financial
              payments, virtual deposit ledgers, completed disputes, and immutable security logs
              (Rule 6(1)(e) 1-year floor) remain preserved as required by law.
            </p>
            <FormField label="Erasure Scope / Reason" htmlFor="dpdp-erasure-reason">
              <Textarea
                id="dpdp-erasure-reason"
                rows={3}
                value={erasureReason}
                onChange={(e) => setErasureReason(e.target.value)}
                placeholder="Describe what non-mandatory records you want erased or anonymized."
              />
            </FormField>
            <Button type="submit" variant="outline" size="sm" isLoading={createRequestMutation.isPending}>
              Submit Erasure Request
            </Button>
          </form>

          <div className="cx-surface space-y-4 p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
              <Trash2 className="h-4 w-4 text-primary" aria-hidden="true" />
              Account Deletion &amp; Anonymization
            </h2>
            <p className="text-xs leading-relaxed text-secondary-text">
              Current eligibility:{' '}
              <strong className="text-on-surface">
                {erasureEligibility?.eligible
                  ? 'Eligible for immediate anonymization'
                  : 'Blocked by open obligations or legal hold'}
              </strong>
            </p>
            {erasureEligibility?.blockReasons?.length > 0 && (
              <ul className="list-disc space-y-1 pl-4 text-xs text-secondary-text">
                {erasureEligibility.blockReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            <div className="rounded-lg border border-outline bg-background p-3 text-xs text-secondary-text">
              <p className="font-semibold text-on-surface">Preserved Statutory Categories:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {(erasureEligibility?.preservedCategories || []).map((cat) => (
                  <li key={cat}>{cat}</li>
                ))}
              </ul>
            </div>
            <Button type="button" variant="danger" size="sm" onClick={() => setShowDeleteModal(true)}>
              Request Account Deletion
            </Button>
          </div>
        </div>
      )}

      {activeTab === 'nomination' && (
        <form onSubmit={handleSaveNomination} className="cx-surface max-w-xl space-y-4 p-5 sm:p-6">
          <h2 className="font-display text-base font-bold text-on-surface">
            Section 14 — Right to Nominate
          </h2>
          <p className="text-xs leading-relaxed text-secondary-text">
            Designate an individual authorized to exercise your CampusX DPDP rights in the event of
            death or incapacity. CampusX stores only their name, relationship, and contact email.
          </p>
          {nomination && (
            <div className="rounded-lg border border-outline bg-background p-3 text-xs">
              <p className="font-semibold text-on-surface">
                Current Nominee: {nomination.nomineeName} ({nomination.nomineeRelationship}) —{' '}
                <Badge variant="neutral">{nomination.status}</Badge>
              </p>
              <p className="mt-1 text-secondary-text">{nomination.nomineeContactEmail}</p>
            </div>
          )}
          <FormField label="Nominee Full Name" htmlFor="dpdp-nom-name" required>
            <Input
              id="dpdp-nom-name"
              required
              value={nomineeName}
              onChange={(e) => setNomineeName(e.target.value)}
              placeholder="e.g. Guardian or Family Member"
            />
          </FormField>
          <FormField label="Relationship" htmlFor="dpdp-nom-rel" required>
            <Input
              id="dpdp-nom-rel"
              required
              value={nomineeRelationship}
              onChange={(e) => setNomineeRelationship(e.target.value)}
              placeholder="e.g. Parent, Sibling, Spouse"
            />
          </FormField>
          <FormField label="Nominee Contact Email" htmlFor="dpdp-nom-email" required>
            <Input
              id="dpdp-nom-email"
              type="email"
              required
              value={nomineeContactEmail}
              onChange={(e) => setNomineeContactEmail(e.target.value)}
              placeholder="nominee@example.com"
            />
          </FormField>
          <label className="flex items-start gap-2.5 text-xs text-on-surface">
            <input
              type="checkbox"
              checked={nomineeConfirmed}
              onChange={(e) => setNomineeConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-outline"
            />
            <span>I confirm this individual is authorized to exercise my DPDP rights upon incapacity or death.</span>
          </label>
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={upsertNominationMutation.isPending}
            >
              Save Nominee
            </Button>
            {nomination?.status === 'ACTIVE' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={revokeNominationMutation.isPending}
                onClick={handleRevokeNomination}
              >
                Revoke Nominee
              </Button>
            )}
          </div>
        </form>
      )}

      {activeTab === 'grievances' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleCreateGrievance} className="cx-surface space-y-4 p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
              <MessageSquareWarning className="h-4 w-4 text-primary" aria-hidden="true" />
              Section 13 &amp; Rule 14 — Submit Privacy Grievance
            </h2>
            <p className="text-xs text-secondary-text">
              Published response SLA: {features?.configuredDeadlines?.grievanceSlaDays ?? 30} days
              (DPDP Rule 14 statutory cap: 90 days). Unresolved grievances may be escalated to DPBI.
            </p>
            <FormField label="Grievance Category" htmlFor="dpdp-grv-cat" required>
              <Select
                id="dpdp-grv-cat"
                value={grievanceCategory}
                onChange={(e) => setGrievanceCategory(e.target.value)}
              >
                {GRIEVANCE_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Subject" htmlFor="dpdp-grv-subject" required>
              <Input
                id="dpdp-grv-subject"
                required
                minLength={5}
                value={grievanceSubject}
                onChange={(e) => setGrievanceSubject(e.target.value)}
                placeholder="Brief summary of privacy grievance"
              />
            </FormField>
            <FormField label="Detailed Description" htmlFor="dpdp-grv-desc" required>
              <Textarea
                id="dpdp-grv-desc"
                rows={4}
                required
                minLength={15}
                value={grievanceDescription}
                onChange={(e) => setGrievanceDescription(e.target.value)}
                placeholder="Provide dates, feature affected, and resolution requested."
              />
            </FormField>
            <Button type="submit" variant="primary" size="sm" isLoading={createGrievanceMutation.isPending}>
              Submit Grievance
            </Button>
          </form>

          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-on-surface">My Grievances</h3>
            {grievances.length === 0 ? (
              <EmptyState
                icon={MessageSquareWarning}
                title="No privacy grievances filed"
                description="Submitted grievances appear here with their statutory SLA deadline and officer updates."
              />
            ) : (
              grievances.map((g) => (
                <div key={g.id} className="cx-surface space-y-2 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-on-surface">{g.grievanceNumber}</span>
                    <Badge variant="neutral">{g.status}</Badge>
                  </div>
                  <p className="font-semibold text-on-surface">{g.subject}</p>
                  <p className="text-secondary-text">{g.description}</p>
                  <p className="tabular-nums text-secondary-text">
                    Due by: {formatISTTimestamp(g.dueAt)} (SLA {g.slaDays}d)
                  </p>
                  <p className="text-[11px] font-medium text-on-surface-variant">
                    Next step: {getPrivacyStatusGuidance(g.status)}
                  </p>
                  {g.resolutionSummary && (
                    <p className="rounded border border-outline bg-background p-2 text-on-surface">
                      <strong>Officer Response:</strong> {g.resolutionSummary}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-on-surface">
              <History className="h-4 w-4 text-primary" aria-hidden="true" />
              Data Principal Request History
            </h2>
            {requests.length === 0 ? (
              <EmptyState
                icon={History}
                title="No rights requests recorded"
                description="Access, correction, erasure, and deletion requests are tracked here."
              />
            ) : (
              requests.map((req) => (
                <div key={req.id} className="cx-surface space-y-1.5 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-on-surface">
                      {req.requestNumber} • {req.requestType}
                    </span>
                    <Badge variant="neutral">{req.status}</Badge>
                  </div>
                  {req.responseSummary && <p className="text-secondary-text">{req.responseSummary}</p>}
                  <p className="tabular-nums text-secondary-text">
                    Submitted: {formatISTTimestamp(req.createdAt)} • SLA Due:{' '}
                    {formatISTTimestamp(req.dueAt)}
                  </p>
                  <div className="pt-1">
                    <DownloadButton
                      label="Download Confirmation PDF"
                      size="sm"
                      variant="outline"
                      onDownload={() =>
                        documentApi.downloadPrivacyRequestPdf(req.id, req.requestNumber)
                      }
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-base font-bold text-on-surface">
              Published Notice Versions
            </h2>
            {noticeHistory.map((ver) => (
              <div key={ver.version} className="cx-surface space-y-1 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-on-surface">Notice v{ver.version}</span>
                  {ver.isCurrent && <Badge variant="neutral">Current</Badge>}
                </div>
                <p className="text-on-surface">{ver.title}</p>
                <p className="tabular-nums text-secondary-text">
                  Effective: {formatISTTimestamp(ver.effectiveFrom)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Confirm Account Deletion & Anonymization"
      >
        <div className="space-y-4 text-xs text-secondary-text">
          <p>
            Confirming will permanently anonymize your profile name, institutional email, student ID,
            department, and delete listing/portfolio photos (unless blocked by an active booking,
            open dispute, or legal hold). Financial payment &amp; deposit ledger records remain
            preserved under statutory accounting retention.
          </p>
          <FormField label="Reason (optional)" htmlFor="dpdp-modal-del-reason">
            <Textarea
              id="dpdp-modal-del-reason"
              rows={2}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Optional reason for deleting account"
            />
          </FormField>
          <label className="flex items-start gap-2.5 text-on-surface">
            <input
              type="checkbox"
              checked={confirmDeleteChecked}
              onChange={(e) => setConfirmDeleteChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-outline"
            />
            <span>I understand this action is irreversible and respects statutory legal holds.</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowDeleteModal(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={!confirmDeleteChecked}
              isLoading={accountDeletionMutation.isPending}
              onClick={handleConfirmAccountDeletion}
            >
              Confirm Account Deletion
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
