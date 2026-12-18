import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useAdminSettingsQuery,
  useUpdateAdminSettingsMutation,
} from '../features/admin/adminHooks.js';
import { AdminCollegeSelect } from '../features/admin/components/AdminCollegeSelect.jsx';
import { AdminMfaPanel } from '../features/admin/components/AdminMfaPanel.jsx';

export function AdminSettings() {
  const [selectedCollegeId, setSelectedCollegeId] = useState('');
  const settingsQuery = useAdminSettingsQuery(
    selectedCollegeId ? { collegeId: selectedCollegeId } : {}
  );
  const updateMutation = useUpdateAdminSettingsMutation();

  const data = settingsQuery.data?.data;
  const canEditGlobal = Boolean(data?.permissions?.canEditGlobal);
  const canEditCollege = Boolean(data?.permissions?.canEditCollegeAnnouncement);

  const [collegeAnnouncement, setCollegeAnnouncement] = useState('');
  const [collegeBanner, setCollegeBanner] = useState('');

  const [globalAnnouncement, setGlobalAnnouncement] = useState('');
  const [globalBanner, setGlobalBanner] = useState('');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [rentalsEnabled, setRentalsEnabled] = useState(true);
  const [servicesEnabled, setServicesEnabled] = useState(true);
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [marketplaceSalesEnabled, setMarketplaceSalesEnabled] = useState(true);
  const [collegeStoreEnabled, setCollegeStoreEnabled] = useState(true);
  const [confirmGlobalSave, setConfirmGlobalSave] = useState(false);

  useEffect(() => {
    if (!data) return;
    if (data.college) {
      setCollegeAnnouncement(data.college.announcementText || '');
      setCollegeBanner(data.college.maintenanceBannerText || '');
    }
    if (data.global) {
      setGlobalAnnouncement(data.global.announcementText || '');
      setGlobalBanner(data.global.maintenanceBannerText || '');
      setMaintenanceMode(Boolean(data.global.maintenanceMode));
      setRentalsEnabled(data.global.rentalsEnabled !== false);
      setServicesEnabled(data.global.servicesEnabled !== false);
      setRegistrationEnabled(data.global.registrationEnabled !== false);
      setMarketplaceSalesEnabled(data.global.marketplaceSalesEnabled !== false);
      setCollegeStoreEnabled(data.global.collegeStoreEnabled !== false);
    }
  }, [data]);

  async function handleSaveCollege(e) {
    e.preventDefault();
    try {
      await updateMutation.mutateAsync({
        scope: 'COLLEGE',
        ...(data?.college?.collegeId ? { collegeId: data.college.collegeId } : {}),
        announcementText: collegeAnnouncement.trim(),
        maintenanceBannerText: collegeBanner.trim(),
      });
      toast.success('College announcement settings saved.');
    } catch (error) {
      toast.error(error?.message || 'Unable to update college settings.');
    }
  }

  async function handleSaveGlobal(e) {
    e.preventDefault();
    if (!confirmGlobalSave) {
      toast.error('Confirm global platform settings change before saving.');
      return;
    }
    try {
      await updateMutation.mutateAsync({
        scope: 'GLOBAL',
        announcementText: globalAnnouncement.trim(),
        maintenanceBannerText: globalBanner.trim(),
        maintenanceMode,
        rentalsEnabled,
        servicesEnabled,
        registrationEnabled,
        marketplaceSalesEnabled,
        collegeStoreEnabled,
      });
      toast.success('Global platform settings updated and audit logged.');
      setConfirmGlobalSave(false);
    } catch (error) {
      toast.error(error?.message || 'Unable to update global settings.');
    }
  }

  if (settingsQuery.isLoading) {
    return <Spinner fullHeight label="Loading platform settings..." />;
  }

  if (settingsQuery.isError) {
    return (
      <ErrorState
        title="Could Not Load Settings"
        message={settingsQuery.error?.message}
        onRetry={() => settingsQuery.refetch()}
      />
    );
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex items-center gap-3.5 p-5 sm:p-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-outline bg-primary-container text-primary">
          <Settings className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold text-on-surface">Platform Settings</h1>
          <p className="mt-0.5 text-sm text-secondary-text">
            Configure campus-level announcements and SUPER_ADMIN global marketplace availability.
          </p>
        </div>
      </div>

      {canEditGlobal && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-4">
          <span className="text-xs font-semibold text-neutral-700">
            Select a campus to manage its specific announcement notice:
          </span>
          <AdminCollegeSelect
            allLabel="No College Selected (Global View)"
            value={selectedCollegeId}
            onChange={setSelectedCollegeId}
          />
        </div>
      )}

      {canEditCollege && (
        <form
          onSubmit={handleSaveCollege}
          className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-neutral-900">
              Campus Announcements (College Scope)
            </h2>
            <Badge variant="info">College Scope</Badge>
          </div>

          <div>
            <label
              htmlFor="college-announcement"
              className="block text-xs font-semibold text-neutral-700"
            >
              Campus Announcement Text
            </label>
            <textarea
              id="college-announcement"
              rows={2}
              value={collegeAnnouncement}
              onChange={(e) => setCollegeAnnouncement(e.target.value)}
              maxLength={400}
              placeholder="e.g. Exam week library pickup hours updated."
              className="mt-1.5 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
          </div>

          <div>
            <label htmlFor="college-banner" className="block text-xs font-semibold text-neutral-700">
              Campus Maintenance Notice
            </label>
            <input
              id="college-banner"
              type="text"
              value={collegeBanner}
              onChange={(e) => setCollegeBanner(e.target.value)}
              maxLength={300}
              className="mt-1.5 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
          </div>

          <Button type="submit" size="sm" isLoading={updateMutation.isPending}>
            Save Campus Notice
          </Button>
        </form>
      )}

      <form
        onSubmit={handleSaveGlobal}
        className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-neutral-900">
              Global Marketplace Availability Controls
            </h2>
            <p className="text-xs text-neutral-500">
              Restricted strictly to SUPER_ADMIN accounts; changes never bypass student verification
              or transaction invariants.
            </p>
          </div>
          <Badge variant={canEditGlobal ? 'success' : 'neutral'}>
            {canEditGlobal ? 'SUPER_ADMIN Editable' : 'Read-Only for College ADMIN'}
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center justify-between rounded-xl border border-neutral-200 p-3.5 text-xs">
            <span className="font-semibold text-neutral-800">Maintenance Banner Active</span>
            <input
              type="checkbox"
              disabled={!canEditGlobal}
              checked={maintenanceMode}
              onChange={(e) => setMaintenanceMode(e.target.checked)}
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-neutral-200 p-3.5 text-xs">
            <span className="font-semibold text-neutral-800">Rentals Listing Creation Enabled</span>
            <input
              type="checkbox"
              disabled={!canEditGlobal}
              checked={rentalsEnabled}
              onChange={(e) => setRentalsEnabled(e.target.checked)}
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-neutral-200 p-3.5 text-xs">
            <span className="font-semibold text-neutral-800">Service Listing Creation Enabled</span>
            <input
              type="checkbox"
              disabled={!canEditGlobal}
              checked={servicesEnabled}
              onChange={(e) => setServicesEnabled(e.target.checked)}
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-neutral-200 p-3.5 text-xs">
            <span className="font-semibold text-neutral-800">New Student Registrations Enabled</span>
            <input
              type="checkbox"
              disabled={!canEditGlobal}
              checked={registrationEnabled}
              onChange={(e) => setRegistrationEnabled(e.target.checked)}
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-neutral-200 p-3.5 text-xs">
            <span className="font-semibold text-neutral-800">Marketplace Product Sales Enabled</span>
            <input
              type="checkbox"
              disabled={!canEditGlobal}
              checked={marketplaceSalesEnabled}
              onChange={(e) => setMarketplaceSalesEnabled(e.target.checked)}
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-neutral-200 p-3.5 text-xs">
            <span className="font-semibold text-neutral-800">Official College Store Enabled</span>
            <input
              type="checkbox"
              disabled={!canEditGlobal}
              checked={collegeStoreEnabled}
              onChange={(e) => setCollegeStoreEnabled(e.target.checked)}
            />
          </label>
        </div>

        <div>
          <label htmlFor="global-announcement" className="block text-xs font-semibold text-neutral-700">
            Global Marketplace Announcement
          </label>
          <textarea
            id="global-announcement"
            rows={2}
            disabled={!canEditGlobal}
            value={globalAnnouncement}
            onChange={(e) => setGlobalAnnouncement(e.target.value)}
            maxLength={400}
            className="mt-1.5 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900 disabled:bg-neutral-50"
          />
        </div>

        <div>
          <label htmlFor="global-banner" className="block text-xs font-semibold text-neutral-700">
            Global Maintenance Banner Text
          </label>
          <input
            id="global-banner"
            type="text"
            disabled={!canEditGlobal}
            value={globalBanner}
            onChange={(e) => setGlobalBanner(e.target.value)}
            maxLength={300}
            className="mt-1.5 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-900 disabled:bg-neutral-50"
          />
        </div>

        {canEditGlobal && (
          <div className="space-y-3 border-t border-neutral-100 pt-3">
            <label className="flex items-center gap-2 text-xs text-neutral-700">
              <input
                type="checkbox"
                checked={confirmGlobalSave}
                onChange={(e) => setConfirmGlobalSave(e.target.checked)}
              />
              Confirm consequential global marketplace changes (recorded in AuditLog)
            </label>
            <Button type="submit" size="sm" isLoading={updateMutation.isPending}>
              Save Global Settings
            </Button>
          </div>
        )}
      </form>

      <AdminMfaPanel />
    </div>
  );
}
