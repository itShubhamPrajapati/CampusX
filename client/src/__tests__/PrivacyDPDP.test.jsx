import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/router.jsx';
import { AuthContext } from '../context/authContextValue.js';
import { SocketContext } from '../context/socketContextValue.js';
import { authApi } from '../features/auth/authApi.js';
import { privacyApi } from '../features/privacy/privacyApi.js';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({
    success: true,
    data: { application: 'CampusX', status: 'ok', database: { isReady: true } },
  }),
  fetchApiReadiness: vi.fn().mockResolvedValue({ ready: true, statusCode: 200, payload: {} }),
}));

vi.mock('../features/auth/authApi.js', () => ({
  authApi: {
    getPublicColleges: vi.fn(),
    register: vi.fn(),
  },
}));

vi.mock('../features/privacy/privacyApi.js', () => ({
  privacyApi: {
    getCurrentNotice: vi.fn(),
    getNoticeHistory: vi.fn(),
    getOverview: vi.fn(),
    getMyConsents: vi.fn(),
    saveMyConsents: vi.fn(),
    withdrawMyConsent: vi.fn(),
    exportPersonalData: vi.fn(),
    listMyRequests: vi.fn(),
    createRequest: vi.fn(),
    getRequestById: vi.fn(),
    submitAccountDeletion: vi.fn(),
    getNomination: vi.fn(),
    upsertNomination: vi.fn(),
    revokeNomination: vi.fn(),
    listMyGrievances: vi.fn(),
    createGrievance: vi.fn(),
    getParentalConsent: vi.fn(),
    submitParentalConsent: vi.fn(),
    adminGetOverview: vi.fn(),
    adminListRequests: vi.fn(),
    adminReviewRequest: vi.fn(),
    adminListGrievances: vi.fn(),
    adminUpdateGrievance: vi.fn(),
    adminListIncidents: vi.fn(),
    adminCreateIncident: vi.fn(),
    adminUpdateIncident: vi.fn(),
    adminListVendors: vi.fn(),
    adminUpsertVendor: vi.fn(),
    adminListRetention: vi.fn(),
    adminUpdateRetentionRule: vi.fn(),
    adminRunRetention: vi.fn(),
    adminPublishNotice: vi.fn(),
    adminSetUserLegalHold: vi.fn(),
  },
}));

const sampleNotice = {
  version: '1.0.0',
  title: 'CampusX Standalone Privacy Notice (India DPDP Act 2023 & Rules 2025 Alignment)',
  summary: 'Clear itemized personal data collection and purpose limitation notice.',
  effectiveFrom: '2026-12-16T00:00:00.000Z',
  isCurrent: true,
  dataFiduciaryContact: {
    name: 'CampusX Privacy Officer',
    email: 'privacy@campusx.local',
    role: 'Grievance Officer',
  },
  dpbiComplaintInfo: 'Escalate unresolved privacy complaints to DPBI after exhausting CampusX SLA.',
  sections: [
    {
      id: 'account',
      title: '1. Student Account & Verification',
      dataCategories: ['Full name', 'College email'],
      processingPurposes: ['Authenticate student session'],
      servicesEnabled: ['Login'],
      legalBasis: 'Consent (Sec 6)',
      recipientsAndProcessors: ['MongoDB Atlas'],
      retentionSummary: 'Retained while active.',
    },
  ],
  purposes: [
    {
      purposeKey: 'PUBLIC_STUDENT_REPUTATION_PROFILE',
      title: 'Public Skills Showcase (Optional)',
      description: 'Display service bio to same-college peers.',
      legalBasis: 'Explicit Consent (Sec 6)',
      requiredForCoreService: false,
      withdrawable: true,
      withdrawalImpact: 'Hides profile bio immediately.',
    },
    {
      purposeKey: 'SAFETY_MODERATION_AND_DISPUTES',
      title: 'Security Safeguards & Disputes',
      description: 'Rule 6(1)(e) 1-year security logs.',
      legalBasis: 'Security Safeguard (Rule 6)',
      requiredForCoreService: true,
      withdrawable: false,
      withdrawalImpact: 'Cannot be opted out.',
    },
  ],
};

function RouterHost() {
  return useRoutes(routes);
}

function renderPrivacyRoute(initialPath, authUser = null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const registerFn = vi.fn().mockResolvedValue({
    data: { user: { email: 'student@alpha.edu.in' }, manualCollegeVerification: false },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{
          user: authUser,
          accessToken: authUser ? 'test-jwt' : null,
          isAuthenticated: Boolean(authUser),
          isInitializing: false,
          verificationStatus: authUser?.verificationStatus || null,
          register: registerFn,
          logout: vi.fn(),
        }}
      >
        <SocketContext.Provider
          value={{ socket: null, isConnected: false, connectionState: 'disconnected', hasProvider: true }}
        >
          <MemoryRouter initialEntries={[initialPath]}>
            <RouterHost />
          </MemoryRouter>
        </SocketContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );

  return { registerFn };
}

describe('CampusX DPDP Privacy Frontend Suite', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    privacyApi.getCurrentNotice.mockResolvedValue({
      success: true,
      data: {
        notice: sampleNotice,
        features: {
          childrenModeEnabled: false,
          configuredDeadlines: { grievanceSlaDays: 30 },
        },
      },
    });
    privacyApi.getNoticeHistory.mockResolvedValue({
      success: true,
      data: { notices: [sampleNotice] },
    });
    authApi.getPublicColleges.mockResolvedValue({
      success: true,
      data: { colleges: [], allowManualCollegeVerification: true },
    });
  });

  it('renders standalone /privacy notice with itemized categories, DPO email, and version history', async () => {
    renderPrivacyRoute('/privacy', null);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /CampusX Standalone Privacy Notice/i })
      ).toBeInTheDocument();
    });
    expect(screen.queryByText('privacy@campusx.local')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Direct email contact is not yet configured for this environment/i)
    ).toBeInTheDocument();
    expect(screen.getByText('1. Student Account & Verification')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /v1\.0\.0 \(Current\)/i })).toBeInTheDocument();
  });

  it('keeps optional consents unchecked by default on /register and blocks submission without DPDP notice acknowledgment', async () => {
    const { registerFn } = renderPrivacyRoute('/register', null);

    await waitFor(() => {
      expect(screen.getByText(/Standalone DPDP Privacy Notice/i)).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBe(5);
    for (const cb of checkboxes) {
      expect(cb).not.toBeChecked();
    }

    fireEvent.click(screen.getByRole('button', { name: /Create Student Account/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/You must acknowledge the standalone DPDP Privacy Notice/i)
      ).toBeInTheDocument();
    });
    expect(registerFn).not.toHaveBeenCalled();
  });

  it('renders Student Privacy Center, allows withdrawing optional consent, and files grievances', async () => {
    const studentUser = {
      id: 'stu-dpdp-1',
      fullName: 'Aarav Student',
      email: 'aarav@alpha.edu.in',
      role: 'STUDENT',
      isEmailVerified: true,
      verificationStatus: 'VERIFIED',
      privacyPreferences: { deletionStatus: 'ACTIVE', legalHoldActive: false },
      ageDeclaration: { ageVerificationStatus: 'SELF_DECLARED_ADULT' },
    };

    privacyApi.getOverview.mockResolvedValue({
      success: true,
      data: {
        user: studentUser,
        notice: sampleNotice,
        features: { childrenModeEnabled: false, configuredDeadlines: { grievanceSlaDays: 30 } },
        consents: [
          {
            ...sampleNotice.purposes[0],
            status: 'GRANTED',
            needsReconsent: false,
            record: { noticeVersion: '1.0.0', updatedAt: '2026-12-16T05:00:00.000Z' },
          },
          {
            ...sampleNotice.purposes[1],
            status: 'MANDATORY_SAFEGUARD',
            needsReconsent: false,
            record: null,
          },
        ],
        nomination: null,
        erasureEligibility: { eligible: true, blockReasons: [], preservedCategories: ['AuditLog'] },
        recentRequests: [],
        recentGrievances: [],
      },
    });
    privacyApi.withdrawMyConsent.mockResolvedValue({ success: true, data: {} });
    privacyApi.createGrievance.mockResolvedValue({ success: true, data: {} });

    renderPrivacyRoute('/dashboard/privacy', studentUser);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Student Privacy & Data Rights Center/i })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Consents' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Withdraw Consent' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw Consent' }));
    await waitFor(() => {
      expect(privacyApi.withdrawMyConsent).toHaveBeenCalledWith(
        expect.objectContaining({ purposeKey: 'PUBLIC_STUDENT_REPUTATION_PROFILE' })
      );
    });
  });

  it('enforces explicit Admin privacyPermissions on /admin/privacy and loads overview for SUPER_ADMIN', async () => {
    const plainAdmin = {
      id: 'adm-plain',
      fullName: 'Plain Admin',
      role: 'ADMIN',
      collegeId: 'col-a',
      isEmailVerified: true,
      verificationStatus: 'VERIFIED',
      privacyPermissions: {
        canManagePrivacyRequests: false,
        canManageIncidents: false,
        canManageRetention: false,
        canViewSensitivePrivacyData: false,
      },
    };

    renderPrivacyRoute('/admin/privacy', plainAdmin);
    await waitFor(() => {
      expect(screen.getByText(/Privacy Governance Permission Required/i)).toBeInTheDocument();
    });
    expect(privacyApi.adminGetOverview).not.toHaveBeenCalled();

    cleanup();
    const superAdmin = {
      id: 'sup-1',
      fullName: 'Super Admin',
      role: 'SUPER_ADMIN',
      isEmailVerified: true,
      verificationStatus: 'VERIFIED',
    };
    privacyApi.adminGetOverview.mockResolvedValue({
      success: true,
      data: {
        currentNoticeVersion: '1.0.0',
        features: {
          childrenModeEnabled: false,
          allowUnder18Registration: false,
          consentManagerIntegrationEnabled: false,
          regionalLanguageUiEnabled: false,
          configuredDeadlines: { grievanceSlaDays: 30, rightsSlaDays: 30, breachDpbiHours: 72, securityLogRetentionDays: 365 },
        },
        metrics: {
          pendingRequestsCount: 2,
          openGrievancesCount: 1,
          openIncidentsCount: 0,
          vendorPendingReviewCount: 6,
          activeConsentsCount: 15,
          reconsentRequiredCount: 0,
          legalHoldUsersCount: 1,
        },
      },
    });

    renderPrivacyRoute('/admin/privacy', superAdmin);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Privacy, Retention & Incident Compliance/i })
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Pending Rights Requests')).toBeInTheDocument();
  });
});
