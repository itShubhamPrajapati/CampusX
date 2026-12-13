import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSplitShell } from '../components/auth/AuthSplitShell.jsx';
import AnimatedContent from '../components/ui/AnimatedContent.jsx';
import { Card } from '../components/ui/Card.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import GlassIcons from '../components/ui/GlassIcons.jsx';
import GlassSurface from '../components/ui/GlassSurface.jsx';
import { SkeletonGrid } from '../components/ui/Skeleton.jsx';
import StarBorder from '../components/ui/StarBorder.jsx';
import BranchedMenu from '../components/ui/BranchedMenu.jsx';
import PillNav from '../components/ui/PillNav.jsx';
import DepthCarousel from '../components/ui/DepthCarousel.jsx';
import PeekRating from '../components/ui/PeekRating.jsx';
import Stepper, { Step } from '../components/ui/Stepper.jsx';
import { RentalImageGallery } from '../features/rentals/components/RentalImageGallery.jsx';
import { DESIGN_TOKENS } from '../constants/designTokens.js';
import { AuthContext } from '../context/authContextValue.js';
import { SocketContext } from '../context/socketContextValue.js';
import { routes } from '../app/router.jsx';

vi.mock('../services/healthService.js', () => ({
  fetchApiHealth: vi.fn().mockResolvedValue({ success: true, data: { status: 'ok', database: { isReady: true } } }),
  fetchApiReadiness: vi.fn().mockResolvedValue({ ready: true, statusCode: 200, payload: {} }),
}));

vi.mock('../features/notifications/notificationApi.js', () => ({
  notificationApi: {
    list: vi.fn().mockResolvedValue({ data: [], meta: { unreadCount: 0 } }),
    markRead: vi.fn().mockResolvedValue({}),
    markAllRead: vi.fn().mockResolvedValue({}),
  },
}));

const verifiedStudent = {
  id: 'stu-stitch-1',
  fullName: 'Stitch QA Student',
  email: 'stitch@campus.ac.in',
  role: 'STUDENT',
  collegeId: 'col-1',
  college: { id: 'col-1', name: 'Demo Engineering College' },
  isEmailVerified: true,
  verificationStatus: 'VERIFIED',
  accountStatus: 'ACTIVE',
};

function RouterHost() {
  return useRoutes(routes);
}

function renderStitchRoute(initialEntry, user = null) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  const authValue = {
    user,
    accessToken: user ? 'test-token' : null,
    isAuthenticated: Boolean(user),
    isInitializing: false,
    login: vi.fn(),
    logout: vi.fn(),
    updateUserState: vi.fn(),
    refreshSession: vi.fn(),
  };

  const socketValue = {
    isConnected: true,
    connectionState: 'connected',
    socket: null,
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <SocketContext.Provider value={socketValue}>
          <MemoryRouter initialEntries={[initialEntry]}>
            <RouterHost />
          </MemoryRouter>
        </SocketContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe('Stitch Design System UI Components & Responsive Layouts', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders Card, SkeletonGrid, EmptyState, and interactive ErrorState retry control cleanly', () => {
    const onRetry = vi.fn();

    render(
      <div>
        <Card data-testid="stitch-card">Crisp Surface Content</Card>
        <SkeletonGrid count={2} />
        <EmptyState
          title="No equipment matches your filter"
          description="Clear your filters to view active campus gear."
        />
        <ErrorState
          title="Connection Interrupted"
          message="Please retry fetching marketplace items."
          onRetry={onRetry}
        />
      </div>
    );

    expect(screen.getByTestId('stitch-card')).toHaveTextContent('Crisp Surface Content');
    expect(screen.getAllByLabelText('Loading content')).toHaveLength(2);
    expect(screen.getByText('No equipment matches your filter')).toBeInTheDocument();
    expect(screen.getByText('Connection Interrupted')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders AuthSplitShell charcoal split branding alongside step progress indicators', () => {
    render(
      <MemoryRouter>
        <AuthSplitShell
          asideTitle="Join your verified campus."
          steps={[
            { title: 'College Email', description: 'Verify domain', active: true, completed: true },
            { title: 'Email OTP', description: 'Confirm code', active: true, completed: false },
          ]}
        >
          <p>Auth Form Slot</p>
        </AuthSplitShell>
      </MemoryRouter>
    );

    expect(screen.getByText('Join your verified campus.')).toBeInTheDocument();
    expect(screen.getByText('College Email')).toBeInTheDocument();
    expect(screen.getByText('Email OTP')).toBeInTheDocument();
    expect(screen.getByText('Auth Form Slot')).toBeInTheDocument();
  });

  it('renders Landing showcase hero and Student Dashboard mobile quick navigation bar cleanly', async () => {
    const { unmount } = renderStitchRoute('/', null);
    expect(await screen.findByText(/CampusX — Rent\. Share\. Earn\. Connect\./i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Browse Rentals/i })).toBeInTheDocument();
    unmount();

    renderStitchRoute('/dashboard', verifiedStudent);
    expect(await screen.findByText(/Welcome to Your Student Workspace/i)).toBeInTheDocument();
    expect(screen.getByText(/Live Workspace Snapshot/i)).toBeInTheDocument();
    expect(screen.getByText(/Quick Campus Actions/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Add Item/i })).toHaveAttribute(
      'href',
      '/dashboard/listings/new'
    );
    expect(screen.getByRole('link', { name: /Post Skill/i })).toHaveAttribute(
      'href',
      '/dashboard/services/new'
    );
    expect(screen.getByText(/Recent Activity/i)).toBeInTheDocument();

    const sidebarToggle = screen.getByRole('button', { name: /Open sidebar/i });
    fireEvent.click(sidebarToggle);
    expect(sidebarToggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(sidebarToggle).toHaveAttribute('aria-expanded', 'false');

    const mobileNav = screen.getByRole('navigation', { name: /Mobile quick workspace navigation/i });
    expect(mobileNav).toBeInTheDocument();
    expect(mobileNav).toHaveTextContent('Rentals');
    expect(mobileNav).toHaveTextContent('Services');
    expect(mobileNav).toHaveTextContent('Bookings');
    expect(mobileNav).toHaveTextContent('Overview');
  });

  it('enforces strictly monochromatic black, white, and grayscale design tokens', () => {
    const colorValues = Object.values(DESIGN_TOKENS.colors);
    expect(DESIGN_TOKENS.colors.primary).toBe('#000000');
    expect(DESIGN_TOKENS.colors.background).toBe('#F5F5F5');
    expect(DESIGN_TOKENS.colors.surface).toBe('#FFFFFF');
    for (const hex of colorValues) {
      const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex);
      expect(m).not.toBeNull();
      // Monochromatic invariant: R === G === B
      expect(m[1].toUpperCase()).toBe(m[2].toUpperCase());
      expect(m[2].toUpperCase()).toBe(m[3].toUpperCase());
    }
  });

  it('renders React Bits GlassSurface and interactive monochrome GlassIcons cleanly', () => {
    const onIconClick = vi.fn();

    render(
      <div>
        <GlassSurface width="100%" height="auto" borderRadius={12} refraction={false}>
          <span>Glass Surface Slot</span>
        </GlassSurface>
        <GlassIcons
          items={[
            {
              id: 'test-glass-icon',
              icon: <span aria-hidden="true">G</span>,
              color: 'graphite',
              label: 'Glass Rentals',
              onClick: onIconClick,
            },
          ]}
          theme="light"
          dispersion={0}
          labels="always"
        />
      </div>
    );

    expect(screen.getByText('Glass Surface Slot')).toBeInTheDocument();
    const iconBtn = screen.getByRole('button', { name: 'Glass Rentals' });
    expect(iconBtn).toBeInTheDocument();
    fireEvent.click(iconBtn);
    expect(onIconClick).toHaveBeenCalledTimes(1);
  });

  it('renders React Bits BranchedMenu with section folding, active state, and Hugeicons cleanly', () => {
    const onSelect = vi.fn();
    const onToggle = vi.fn();

    render(
      <BranchedMenu
        defaultOpen={[0]}
        defaultActive="quick"
        onSelect={onSelect}
        onToggle={onToggle}
      />
    );

    const gettingStartedBtn = screen.getByRole('button', { name: 'Getting started' });
    const componentsBtn = screen.getByRole('button', { name: 'Components' });
    expect(gettingStartedBtn).toHaveAttribute('aria-expanded', 'true');
    expect(componentsBtn).toHaveAttribute('aria-expanded', 'false');

    const quickStartBtn = screen.getByRole('button', { name: 'Quick start' });
    expect(quickStartBtn).toHaveAttribute('aria-current', 'true');

    fireEvent.click(componentsBtn);
    expect(onToggle).toHaveBeenCalledWith(1, true);
    expect(componentsBtn).toHaveAttribute('aria-expanded', 'true');

    const overlaysBtn = screen.getByRole('button', { name: 'Overlays' });
    fireEvent.click(overlaysBtn);
    expect(onSelect).toHaveBeenCalledWith('overlays', expect.objectContaining({ label: 'Overlays' }));
    expect(overlaysBtn).toHaveAttribute('aria-current', 'true');
  });

  it('renders React Bits AnimatedContent and StarBorder cleanly in monochrome', () => {
    const onStarClick = vi.fn();

    render(
      <MemoryRouter>
        <AnimatedContent trigger="mount" distance={20} duration={0.2}>
          <p>Animated Child Content</p>
        </AnimatedContent>
        <StarBorder theme="dark" onClick={onStarClick}>
          Launch CampusX
        </StarBorder>
      </MemoryRouter>
    );

    expect(screen.getByText('Animated Child Content')).toBeInTheDocument();
    const starBtn = screen.getByRole('button', { name: 'Launch CampusX' });
    expect(starBtn).toBeInTheDocument();
    fireEvent.click(starBtn);
    expect(onStarClick).toHaveBeenCalledTimes(1);
  });

  it('renders React Bits PillNav with glass theme, active link, and collapsible menu', () => {
    const onItemClick = vi.fn();

    render(
      <div>
        <PillNav
          items={[
            { label: 'Home', href: '/' },
            { label: 'Rentals', href: '/rentals' },
            { label: 'Services', href: '/services' },
          ]}
          activeHref="/rentals"
          theme="light"
          surface="glass"
          collapse="never"
          onItemClick={onItemClick}
        />
        <PillNav
          items={[{ label: 'Compact Item', href: '#compact' }]}
          collapse="always"
          ariaLabel="Compact Pill Navigation"
        />
      </div>
    );

    const rentalsLink = screen.getByRole('link', { name: 'Rentals' });
    expect(rentalsLink).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('link', { name: 'Services' }));
    expect(onItemClick).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Services', href: '/services' }),
      2,
      expect.any(Object)
    );

    const menuToggle = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(menuToggle);
    expect(screen.getByRole('link', { name: 'Compact Item' })).toBeInTheDocument();
  });

  it('renders DepthCarousel inside RentalImageGallery with slide controls and thumbnail sync', () => {
    const onChange = vi.fn();
    const images = [
      { id: 'img-1', url: 'https://example.com/cam1.jpg', alt: 'Camera Front' },
      { id: 'img-2', url: 'https://example.com/cam2.jpg', alt: 'Camera Side' },
      { id: 'img-3', url: 'https://example.com/cam3.jpg', alt: 'Camera Lens' },
    ];

    render(
      <div>
        <RentalImageGallery images={images} title="Canon EOS" />
        <DepthCarousel items={images.map((i) => ({ image: i.url, alt: i.alt }))} onChange={onChange} />
      </div>
    );

    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View image 2' }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();

    const nextButtons = screen.getAllByRole('button', { name: 'Next slide' });
    fireEvent.click(nextButtons[0]);
    expect(screen.getByText('3 / 3')).toBeInTheDocument();

    fireEvent.click(nextButtons[1]);
    expect(onChange).toHaveBeenCalledWith(1, expect.objectContaining({ alt: 'Camera Side' }));
  });

  it('renders React Bits PeekRating cleanly in monochrome', () => {
    const onRate = vi.fn();

    render(
      <div>
        <PeekRating
          defaultValue={3}
          labels={['Poor', 'Fair', 'Good', 'Great', 'Superb']}
          onChange={onRate}
        />
        <PeekRating value={4} readOnly ariaLabel="Readonly score" />
      </div>
    );

    const fifthStar = screen.getByRole('radio', { name: '5 of 5, Superb' });
    fireEvent.keyDown(fifthStar, { key: 'End' });
    expect(onRate).toHaveBeenCalledWith(5);

    expect(screen.getByRole('img', { name: '4 of 5' })).toBeInTheDocument();
  });

  it('renders React Bits Stepper interactively with navigation and completion state', () => {
    const onStepChange = vi.fn();
    const onFinalStepCompleted = vi.fn();

    render(
      <Stepper
        initialStep={1}
        onStepChange={onStepChange}
        onFinalStepCompleted={onFinalStepCompleted}
        backButtonText="Back"
        nextButtonText="Continue"
        completeButtonText="Finish"
        completedContent={<p>All Steps Complete</p>}
        theme="light"
      >
        <Step title="Verify">
          <p>Step One Body</p>
        </Step>
        <Step title="Reserve">
          <p>Step Two Body</p>
        </Step>
      </Stepper>
    );

    expect(screen.getByText('Step One Body')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(onStepChange).toHaveBeenCalledWith(2);
    expect(screen.getByText('Step Two Body')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(onStepChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: /Step 2: Reserve/i }));
    fireEvent.click(screen.getByRole('button', { name: /Finish/i }));
    expect(onFinalStepCompleted).toHaveBeenCalledTimes(1);
    expect(screen.getByText('All Steps Complete')).toBeInTheDocument();
  });
});
