import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  CheckCircle2,
  Database,
  Eye,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import GlassIcons from '../components/ui/GlassIcons.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { authApi } from '../features/auth/authApi.js';
import { rejectReasonSchema } from '../features/auth/authSchemas.js';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import { useAdminOverviewAnalyticsQuery } from '../features/admin/adminHooks.js';
import { AdminStatsGrid } from '../features/admin/components/AdminStatsGrid.jsx';
import { useApiHealth, useApiReadiness } from '../hooks/useApiHealth.js';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

const STATUS_TABS = [
  { key: 'PENDING_VERIFICATION', label: 'Pending' },
  { key: 'VERIFIED', label: 'Verified' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'ALL', label: 'All Students' },
];

export function AdminDashboard() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('PENDING_VERIFICATION');
  const [page, setPage] = useState(1);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [rejectingStudentId, setRejectingStudentId] = useState(null);

  const health = useApiHealth();
  const readiness = useApiReadiness();
  const overviewQuery = useAdminOverviewAnalyticsQuery({ preset: '30d' });

  const verificationsQuery = useQuery({
    queryKey: ['admin-verifications', statusFilter, page],
    queryFn: () => authApi.listAdminVerifications({ status: statusFilter, page, limit: 15 }),
  });

  const detailQuery = useQuery({
    queryKey: ['admin-verification-detail', selectedStudentId],
    queryFn: () => authApi.getAdminVerificationDetails(selectedStudentId),
    enabled: Boolean(selectedStudentId),
  });

  const rejectForm = useForm({
    resolver: zodResolver(rejectReasonSchema),
    defaultValues: { reason: '' },
  });

  const approveMutation = useMutation({
    mutationFn: (userId) => authApi.approveVerification(userId),
    onSuccess: () => {
      toast.success('Student verification approved!');
      setRejectingStudentId(null);
      queryClient.invalidateQueries({ queryKey: ['admin-verifications'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      if (selectedStudentId) {
        queryClient.invalidateQueries({ queryKey: ['admin-verification-detail', selectedStudentId] });
      }
    },
    onError: (err) => {
      toast.error(err.message || 'Could not approve verification.');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ userId, reason }) => authApi.rejectVerification(userId, reason),
    onSuccess: () => {
      toast.success('Student verification rejected.');
      setRejectingStudentId(null);
      rejectForm.reset();
      queryClient.invalidateQueries({ queryKey: ['admin-verifications'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      if (selectedStudentId) {
        queryClient.invalidateQueries({ queryKey: ['admin-verification-detail', selectedStudentId] });
      }
    },
    onError: (err) => {
      toast.error(err.message || 'Could not reject verification.');
    },
  });

  function refreshAll() {
    health.refetch();
    readiness.refetch();
    verificationsQuery.refetch();
    overviewQuery.refetch();
  }

  function handleRejectSubmit(values) {
    if (!rejectingStudentId) return;
    rejectMutation.mutate({ userId: rejectingStudentId, reason: values.reason });
  }

  const verifications = verificationsQuery.data?.data?.verifications || [];
  const queuePagination = verificationsQuery.data?.meta || { page: 1, totalPages: 1 };
  const selectedDetail = detailQuery.data?.data?.verification;

  return (
    <div className="cx-enter space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <Badge variant="indigo">ADMIN / SUPER_ADMIN Console</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold text-on-surface">
            CampusX Moderation &amp; Governance
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Review student ID submissions, approve verified students, or reject with feedback.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refreshAll} className="shrink-0">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh Queue &amp; Diagnostics
        </Button>
      </div>

      {/* Quick Campus Actions (Admin Modules) */}
      <section className="cx-surface min-w-0 overflow-x-clip p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline pb-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-on-surface">Quick Campus Actions</h2>
            <p className="mt-1 text-xs text-secondary-text">
              Jump straight to college analytics, student directory, disputes, and governance settings.
            </p>
          </div>
        </div>
        <div className="mt-4">
          <GlassIcons
            linkComponent={Link}
            items={[
              {
                id: 'admin-analytics',
                to: '/admin/analytics',
                icon: <BarChart3 aria-hidden="true" />,
                color: 'obsidian',
                label: 'Analytics',
              },
              {
                id: 'admin-marketplace',
                to: '/admin/marketplace',
                icon: <TrendingUp aria-hidden="true" />,
                color: 'charcoal',
                label: 'Trends',
              },
              {
                id: 'admin-users',
                to: '/admin/users',
                icon: <Users aria-hidden="true" />,
                color: 'graphite',
                label: 'Students',
              },
              {
                id: 'admin-disputes',
                to: '/admin/disputes',
                icon: <ShieldAlert aria-hidden="true" />,
                color: 'slate',
                label: 'Disputes',
              },
              {
                id: 'admin-audit-logs',
                to: '/admin/audit-logs',
                icon: <ScrollText aria-hidden="true" />,
                color: 'obsidian',
                label: 'Audit Logs',
              },
              {
                id: 'admin-settings',
                to: '/admin/settings',
                icon: <Settings aria-hidden="true" />,
                color: 'charcoal',
                label: 'Settings',
              },
            ]}
            size={72}
            gap={40}
            columns={6}
            roundness={0.55}
            refraction={0.75}
            bevel={0.6}
            dispersion={0}
            frost={0.25}
            shine={0.85}
            tint="#e5e5e5"
            tintOpacity={0.22}
            iconColor="#ffffff"
            plate="tilt"
            tilt={22}
            hover="lift"
            parallax={1}
            labels="always"
            intro={false}
            theme="light"
          />
        </div>
      </section>

      {/* Live Overview KPIs */}
      {overviewQuery.isLoading ? (
        <Spinner label="Loading live platform metrics..." />
      ) : overviewQuery.isError ? (
        <ErrorState
          title="Could Not Load Admin Metrics"
          message={overviewQuery.error?.message}
          onRetry={() => overviewQuery.refetch()}
        />
      ) : (
        overviewQuery.data?.data && (
          <div className="space-y-3">
            <AdminStatsGrid
              snapshot={overviewQuery.data.data.currentSnapshot}
              comparisons={overviewQuery.data.data.periodComparisons}
            />
            {overviewQuery.data.data.simulatedFinanceSummary && (
              <div className="rounded-xl border border-info/25 bg-info-container px-4 py-2.5 text-xs tabular-nums text-on-info-container">
                <strong>{overviewQuery.data.data.simulatedFinanceSummary.disclaimer}</strong>{' '}
                Simulated Volume:{' '}
                <strong>
                  {formatPaiseToINR(
                    overviewQuery.data.data.simulatedFinanceSummary.simulatedPaymentVolumePaise
                  )}
                </strong>{' '}
                ({overviewQuery.data.data.simulatedFinanceSummary.simulatedSuccessfulPaymentCount}{' '}
                payments)
              </div>
            )}
          </div>
        )
      )}

      {/* Verification Queue */}
      <div className="cx-surface p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-outline pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-on-surface">
              Student Verification Queue
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                  setSelectedStudentId(null);
                  setRejectingStudentId(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === tab.key
                    ? 'bg-primary text-on-primary'
                    : 'border border-outline bg-background text-secondary-text hover:bg-surface-variant'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5">
          {verificationsQuery.isLoading ? (
            <Spinner label="Loading student verifications..." />
          ) : verificationsQuery.isError ? (
            <ErrorState
              title="Unable to Load Verification Queue"
              message={verificationsQuery.error?.message}
              onRetry={() => verificationsQuery.refetch()}
            />
          ) : verifications.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title={`No students in "${statusFilter.replace(/_/g, ' ')}"`}
              description="When students verify their email and submit their Student ID, they will appear here for review."
            />
          ) : (
            <div className="space-y-3">
              {verifications.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-outline bg-background p-4"
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-on-surface">{item.fullName}</span>
                        <Badge
                          variant={
                            item.verificationStatus === 'VERIFIED'
                              ? 'success'
                              : item.verificationStatus === 'REJECTED'
                                ? 'error'
                                : item.verificationStatus === 'PENDING_VERIFICATION'
                                  ? 'warning'
                                  : 'neutral'
                          }
                        >
                          {item.verificationStatus.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <p className="text-xs text-neutral-600">
                        {item.email} • College: {item.college?.name || 'Manual Verification'}
                      </p>
                      <p className="text-xs text-neutral-600">
                        ID: <span className="font-semibold">{item.studentId || '—'}</span> •{' '}
                        {item.department || '—'} • {formatAcademicYear(item.academicYear)} •
                        Submitted: {formatISTTimestamp(item.submittedAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setSelectedStudentId((prev) => (prev === item.id ? null : item.id))
                        }
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        Details
                      </Button>

                      {item.verificationStatus === 'PENDING_VERIFICATION' && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            isLoading={approveMutation.isPending}
                            onClick={() => approveMutation.mutate(item.id)}
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            Approve
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => {
                              setRejectingStudentId(item.id);
                              rejectForm.reset();
                            }}
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {rejectingStudentId === item.id && (
                    <form
                      onSubmit={rejectForm.handleSubmit(handleRejectSubmit)}
                      className="mt-4 space-y-3 rounded-xl border border-outline bg-surface p-4"
                      noValidate
                    >
                      <FormField
                        label="Rejection Reason"
                        htmlFor={`reject-reason-${item.id}`}
                        required
                        error={rejectForm.formState.errors.reason?.message}
                      >
                        <Input
                          id={`reject-reason-${item.id}`}
                          placeholder="Explain what needs correction (e.g. Student ID format mismatch)"
                          error={Boolean(rejectForm.formState.errors.reason)}
                          {...rejectForm.register('reason')}
                        />
                      </FormField>
                      <div className="flex gap-2">
                        <Button
                          type="submit"
                          variant="danger"
                          size="sm"
                          isLoading={rejectMutation.isPending}
                        >
                          Confirm Rejection
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setRejectingStudentId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              ))}

              {queuePagination.totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-xs text-neutral-600">
                    Page {queuePagination.page || page} of {queuePagination.totalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= queuePagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {selectedStudentId && selectedDetail && (
          <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50/40 p-4 text-xs">
            <p className="font-bold text-neutral-900">
              Verification Detail: {selectedDetail.fullName}
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              <div>Email Verified: {selectedDetail.isEmailVerified ? 'Yes' : 'No'}</div>
              <div>Student ID: {selectedDetail.studentId || '—'}</div>
              <div>Account Status: {selectedDetail.accountStatus}</div>
              <div>Department: {selectedDetail.department || '—'}</div>
              <div>Year: {formatAcademicYear(selectedDetail.academicYear)}</div>
              <div>Reviewed At (IST): {formatISTTimestamp(selectedDetail.reviewedAt)}</div>
            </div>
            {selectedDetail.rejectionReason && (
              <p className="mt-2 text-neutral-700">
                Last Rejection Reason: {selectedDetail.rejectionReason}
              </p>
            )}
          </div>
        )}
      </div>

      {/* System Diagnostics (Collapsed by default) */}
      <details className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-card">
        <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-semibold text-neutral-800">
          <span className="flex items-center gap-2">
            <Database className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Database &amp; System Readiness Status
          </span>
          <Badge variant={readiness.data?.ready ? 'success' : 'warning'}>
            {readiness.isLoading ? 'Checking...' : readiness.data?.ready ? 'Connected' : 'Attention'}
          </Badge>
        </summary>

        <div className="mt-4 border-t border-neutral-100 pt-4">
          {readiness.isLoading ? (
            <Spinner label="Checking MongoDB readiness..." />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant={readiness.data?.ready ? 'success' : 'warning'}>
                  HTTP {readiness.data?.statusCode || '503'}
                </Badge>
                <span className="text-sm font-medium text-neutral-700">
                  {readiness.data?.ready
                    ? 'Database is connected and ready.'
                    : readiness.data?.payload?.message ||
                      'Database is currently unconfigured or disconnected.'}
                </span>
              </div>
              <pre className="overflow-x-auto rounded-xl bg-secondary p-4 text-xs text-on-secondary">
                {JSON.stringify(readiness.data?.payload ?? {}, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
