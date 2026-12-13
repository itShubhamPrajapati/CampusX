import { useState } from 'react';
import { ShieldBan, ShieldCheck, UserCheck, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useAdminUserDetailQuery,
  useAdminUsersQuery,
  useUpdateAdminUserStatusMutation,
} from '../features/admin/adminHooks.js';
import { AdminCollegeSelect } from '../features/admin/components/AdminCollegeSelect.jsx';
import { CsvExportButton } from '../features/admin/components/CsvExportButton.jsx';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import { formatISTTimestamp } from '../utils/formatters.js';

export function AdminUsers() {
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('ALL');
  const [verificationStatus, setVerificationStatus] = useState('ALL');
  const [accountStatus, setAccountStatus] = useState('ALL');
  const [collegeId, setCollegeId] = useState('');
  const [page, setPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [confirmToggle, setConfirmToggle] = useState(false);

  const listQuery = useAdminUsersQuery({
    search,
    ...(department.trim() ? { department: department.trim() } : {}),
    academicYear,
    verificationStatus,
    accountStatus,
    ...(collegeId ? { collegeId } : {}),
    page,
    limit: 15,
  });
  const detailQuery = useAdminUserDetailQuery(selectedUserId);
  const updateStatusMutation = useUpdateAdminUserStatusMutation();

  const users = listQuery.data?.data?.users ?? [];
  const pagination = listQuery.data?.data?.pagination ?? { page: 1, totalPages: 1 };
  const activeDetail = detailQuery.data?.data;

  async function handleAccountStatusChange(user, nextStatus) {
    if (statusReason.trim().length < 10) {
      toast.error('Provide a reason (minimum 10 characters) for the audit trail.');
      return;
    }
    if (!confirmToggle) {
      toast.error('Please check the explicit confirmation box before changing account status.');
      return;
    }

    try {
      await updateStatusMutation.mutateAsync({
        userId: user.id,
        payload: {
          accountStatus: nextStatus,
          reason: statusReason.trim(),
          confirm: true,
        },
      });
      toast.success(`Student account updated to ${nextStatus}.`);
      setStatusReason('');
      setConfirmToggle(false);
    } catch (error) {
      toast.error(error?.message || 'Unable to update account status.');
    }
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-extrabold text-on-surface sm:text-2xl">
            Student Directory & Account Governance
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Search verified students, inspect moderation summaries, and safely suspend or restore
            accounts with full audit logging.
          </p>
        </div>

        <CsvExportButton dataset="students" label="Export Students CSV" />
      </div>

      {/* Filters */}
      <div className="flex min-w-0 flex-wrap items-center gap-2.5 rounded-xl border border-outline bg-surface p-4 shadow-card">
        <input
          type="search"
          aria-label="Search students"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search student name..."
          className="min-h-[40px] w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-56"
        />

        <input
          type="text"
          aria-label="Department filter"
          value={department}
          onChange={(e) => {
            setDepartment(e.target.value);
            setPage(1);
          }}
          placeholder="Department (e.g. CSE)"
          className="min-h-[40px] w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 sm:w-44"
        />

        <select
          aria-label="Academic year filter"
          value={academicYear}
          onChange={(e) => {
            setAcademicYear(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface sm:w-auto"
        >
          <option value="ALL">All Academic Years</option>
          <option value="FIRST_YEAR">First Year</option>
          <option value="SECOND_YEAR">Second Year</option>
          <option value="THIRD_YEAR">Third Year</option>
          <option value="FOURTH_YEAR">Fourth Year</option>
          <option value="POSTGRADUATE">Postgraduate</option>
        </select>

        <select
          aria-label="Verification status filter"
          value={verificationStatus}
          onChange={(e) => {
            setVerificationStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface sm:w-auto"
        >
          <option value="ALL">All Verification States</option>
          <option value="VERIFIED">Verified</option>
          <option value="PENDING_VERIFICATION">Pending Verification</option>
          <option value="REJECTED">Rejected</option>
          <option value="NOT_SUBMITTED">Not Submitted</option>
        </select>

        <select
          aria-label="Account status filter"
          value={accountStatus}
          onChange={(e) => {
            setAccountStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] w-full max-w-full min-w-0 rounded-lg border border-outline bg-surface px-3 py-2 text-xs font-semibold text-on-surface sm:w-auto"
        >
          <option value="ALL">All Account States</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
        </select>

        <AdminCollegeSelect
          value={collegeId}
          onChange={(val) => {
            setCollegeId(val);
            setPage(1);
          }}
        />

        {(search ||
          department ||
          academicYear !== 'ALL' ||
          verificationStatus !== 'ALL' ||
          accountStatus !== 'ALL' ||
          collegeId) && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSearch('');
              setDepartment('');
              setAcademicYear('ALL');
              setVerificationStatus('ALL');
              setAccountStatus('ALL');
              setCollegeId('');
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        )}
      </div>

      {listQuery.isLoading ? (
        <Spinner fullHeight label="Loading student directory..." />
      ) : listQuery.isError ? (
        <ErrorState
          title="Could Not Load Students"
          message={listQuery.error?.message}
          onRetry={() => listQuery.refetch()}
        />
      ) : (
        <div className="grid min-w-0 gap-6 lg:grid-cols-[1fr_360px]">
          <div className="min-w-0 space-y-3">
            {users.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline bg-surface p-10 text-center">
                <Users className="mx-auto h-8 w-8 text-outline-variant" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-on-surface">No matching students</p>
              </div>
            ) : (
              users.map((student) => {
                const selected = student.id === selectedUserId;
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => {
                      setSelectedUserId(student.id);
                      setStatusReason('');
                      setConfirmToggle(false);
                    }}
                    className={[
                      'flex w-full min-w-0 flex-col items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors sm:flex-row sm:items-center',
                      selected
                        ? 'border-primary bg-background shadow-card'
                        : 'border-outline bg-surface hover:bg-background',
                    ].join(' ')}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-on-surface">{student.fullName}</p>
                      <p className="mt-0.5 break-words text-xs text-secondary-text">
                        {student.department || 'Department unset'} •{' '}
                        {formatAcademicYear(student.academicYear)} •{' '}
                        {student.college?.name || 'College'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          student.verificationStatus === 'VERIFIED'
                            ? 'success'
                            : student.verificationStatus === 'PENDING_VERIFICATION'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {student.verificationStatus}
                      </Badge>
                      <Badge variant={student.accountStatus === 'ACTIVE' ? 'info' : 'error'}>
                        {student.accountStatus}
                      </Badge>
                    </div>
                  </button>
                );
              })
            )}

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <span className="text-xs text-neutral-600">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            {!selectedUserId ? (
              <div className="py-12 text-center text-xs text-neutral-500">
                <UserCheck className="mx-auto h-8 w-8 text-neutral-300" aria-hidden="true" />
                <p className="mt-2 font-semibold text-neutral-700">Select a student</p>
                <p className="mt-1">View safety metrics or suspend/restore account status.</p>
              </div>
            ) : detailQuery.isLoading ? (
              <Spinner label="Loading student summary..." />
            ) : !activeDetail?.user ? (
              <p className="text-xs text-neutral-500">Unable to load details.</p>
            ) : (
              <div className="space-y-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-neutral-900">
                      {activeDetail.user.fullName}
                    </h2>
                    <Badge variant={activeDetail.user.accountStatus === 'ACTIVE' ? 'info' : 'error'}>
                      {activeDetail.user.accountStatus}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    {activeDetail.user.college?.name || 'Campus'} •{' '}
                    {activeDetail.user.department || 'Department unset'} •{' '}
                    {formatAcademicYear(activeDetail.user.academicYear)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-400">
                    Joined {formatISTTimestamp(activeDetail.user.createdAt)} • Verification:{' '}
                    {activeDetail.user.verificationStatus}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-2 rounded-xl bg-neutral-50 p-3 text-xs">
                  <div>
                    <dt className="text-neutral-500">Reports Received</dt>
                    <dd className="font-bold text-neutral-900">
                      {activeDetail.moderationSummary?.reportsReceivedCount ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Reports Filed</dt>
                    <dd className="font-bold text-neutral-900">
                      {activeDetail.moderationSummary?.reportsFiledCount ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Rentals Listed</dt>
                    <dd className="font-bold text-neutral-900">
                      {activeDetail.moderationSummary?.rentalListingsCount ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Services Listed</dt>
                    <dd className="font-bold text-neutral-900">
                      {activeDetail.moderationSummary?.serviceListingsCount ?? 0}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-3 border-t border-neutral-100 pt-4">
                  <label
                    htmlFor="user-status-reason"
                    className="block text-xs font-semibold text-neutral-700"
                  >
                    Administrative Reason (min 10 chars)
                  </label>
                  <textarea
                    id="user-status-reason"
                    rows={3}
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    placeholder="Document reason for suspension or restoration..."
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs text-neutral-900"
                  />

                  <label className="flex items-center gap-2 text-xs text-neutral-700">
                    <input
                      type="checkbox"
                      checked={confirmToggle}
                      onChange={(e) => setConfirmToggle(e.target.checked)}
                    />
                    Confirm account status change (logged to immutable AuditLog)
                  </label>

                  {activeDetail.user.accountStatus === 'ACTIVE' ? (
                    <Button
                      size="sm"
                      variant="danger"
                      className="w-full"
                      isLoading={updateStatusMutation.isPending}
                      onClick={() => handleAccountStatusChange(activeDetail.user, 'SUSPENDED')}
                    >
                      <ShieldBan className="h-4 w-4" aria-hidden="true" />
                      Suspend Student Account
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      className="w-full"
                      isLoading={updateStatusMutation.isPending}
                      onClick={() => handleAccountStatusChange(activeDetail.user, 'ACTIVE')}
                    >
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Restore Student Account
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
