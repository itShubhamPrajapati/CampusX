import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  CalendarCheck,
  GraduationCap,
  Home,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  PlusCircle,
  Receipt,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tag,
  User,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ApiHealthBadge } from '../components/common/ApiHealthBadge.jsx';
import { ErrorBoundary } from '../components/common/ErrorBoundary.jsx';
import BranchedMenu from '../components/ui/BranchedMenu.jsx';
import { Button } from '../components/ui/Button.jsx';
import PillNav from '../components/ui/PillNav.jsx';
import { NotificationBell } from '../features/notifications/NotificationBell.jsx';
import { useAuth } from '../hooks/useAuth.js';

function PillRouterLink({ href, ...rest }) {
  return <Link to={href} {...rest} />;
}

const WORKSPACE_PILL_LINKS = [
  { href: '/dashboard', label: 'Overview' },
  { href: '/dashboard/marketplace', label: 'My Orders' },
  { href: '/buy', label: 'Buy' },
  { href: '/rent', label: 'Rent' },
  { href: '/sell', label: 'Sell' },
  { href: '/dashboard/messages', label: 'Messages' },
];

const SIDEBAR_SECTIONS = [
  {
    heading: 'Marketplace',
    links: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/buy', label: 'Buy Products', icon: ShoppingBag },
      { to: '/rent', label: 'Rent Equipment', icon: Package },
      { to: '/college-store', label: 'Official College Store', icon: Store },
      { to: '/sell', label: 'Sell / List Product', icon: Tag },
      { to: '/services', label: 'CampusX Skills', icon: Briefcase },
    ],
  },
  {
    heading: 'My Activity',
    links: [
      { to: '/dashboard/marketplace', label: 'My Marketplace & Orders', icon: ShoppingBag },
      { to: '/dashboard/listings', label: 'My Listings', icon: ListChecks, end: true },
      { to: '/dashboard/listings/new', label: 'Add Rental Item', icon: PlusCircle },
      { to: '/dashboard/bookings', label: 'My Bookings', icon: CalendarCheck },
      { to: '/dashboard/booking-requests', label: 'Incoming Rental Requests', icon: Inbox },
      { to: '/dashboard/services', label: 'My Services', icon: Briefcase, end: true },
      { to: '/dashboard/services/new', label: 'Post a Service', icon: PlusCircle },
      { to: '/dashboard/service-orders', label: 'My Service Orders', icon: ShoppingBag },
      { to: '/dashboard/service-requests', label: 'Incoming Service Requests', icon: Inbox },
    ],
  },
  {
    heading: 'Account',
    links: [
      { to: '/dashboard/messages', label: 'Messages', icon: MessageSquare },
      { to: '/dashboard/notifications', label: 'Notifications', icon: Bell },
      { to: '/dashboard/reviews', label: 'Reviews & Reputation', icon: Star },
      { to: '/profile', label: 'My Profile', icon: User },
      { to: '/profile/services', label: 'Service Provider Profile', icon: Sparkles },
      { to: '/dashboard/transactions', label: 'Transactions', icon: Receipt },
      { to: '/dashboard/deposits', label: 'Deposits', icon: Shield },
      { to: '/dashboard/disputes', label: 'Disputes', icon: ShieldAlert },
      { to: '/dashboard/privacy', label: 'Privacy Center (DPDP)', icon: Shield },
      { to: '/', label: 'Public Home', icon: Home, end: true },
    ],
  },
];

export function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const openSidebarBtnRef = useRef(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSidebarOpen(false);
        openSidebarBtnRef.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebarOpen]);

  const branchedSections = SIDEBAR_SECTIONS.map((section) => ({
    label: section.heading,
    children: section.links.map(({ to, label, icon: Icon }) => ({
      value: to,
      to,
      label,
      icon: <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />,
    })),
  }));

  const sortedTargets = SIDEBAR_SECTIONS.flatMap((section) => section.links).sort(
    (a, b) => b.to.length - a.to.length,
  );
  const activeRoute =
    sortedTargets.find((item) => {
      if (item.to === '/' || item.to === '/dashboard') {
        return pathname === item.to;
      }
      return pathname === item.to || pathname.startsWith(`${item.to}/`);
    })?.to ?? '';

  async function handleLogout() {
    await logout();
    toast.success('Signed out.');
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen bg-background text-on-background">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-secondary/45 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="student-workspace-sidebar"
        aria-label="Student workspace sidebar"
        className={[
          'fixed inset-y-0 left-0 z-50 flex w-[272px] max-w-[85vw] shrink-0 flex-col border-r border-outline bg-surface/95 backdrop-blur-md transition-transform duration-surface-enter lg:static lg:max-w-none lg:translate-x-0 lg:bg-surface lg:backdrop-blur-none',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="flex h-16 items-center justify-between border-b border-outline px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-on-primary">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-title text-base font-extrabold text-on-surface">
              Campus<span className="text-primary">X</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-low lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-5">
          <BranchedMenu
            items={branchedSections}
            defaultOpen={[0, 1, 2]}
            activeValue={activeRoute}
            LinkComponent={Link}
            onSelect={() => setSidebarOpen(false)}
            color="#111111"
            accentColor="#000000"
            lineColor="#d4d4d4"
            width={244}
            rowHeight={34}
            indent={34}
            trunk={12}
            radius={9}
            lineWidth={1.5}
            fontSize={13}
            drawDuration={350}
            foldDuration={260}
            className="w-full"
          />

          <div className="border-t border-outline pt-4">
            <div className="mb-3 px-3">
              <p className="truncate text-xs font-semibold text-on-surface">{user?.fullName}</p>
              <p className="truncate text-[11px] text-secondary-text">{user?.email}</p>
            </div>
            <Button variant="outline" size="sm" className="w-full" onClick={handleLogout}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Logout
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-2.5 z-20 mx-3 mt-2.5 sm:mx-6">
          <div className="cx-glass rounded-full shadow-card">
            <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  ref={openSidebarBtnRef}
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-expanded={sidebarOpen}
                  aria-controls="student-workspace-sidebar"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline bg-surface text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
                  aria-label="Open sidebar"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="truncate font-title text-sm font-bold text-on-surface sm:text-base xl:hidden">
                  Student Dashboard
                </p>
                <div className="hidden xl:block">
                  <PillNav
                    items={WORKSPACE_PILL_LINKS}
                    activeHref={
                      WORKSPACE_PILL_LINKS.find((item) =>
                        item.href === '/dashboard'
                          ? pathname === '/dashboard'
                          : pathname === item.href || pathname.startsWith(`${item.href}/`)
                      )?.href ?? ''
                    }
                    linkComponent={PillRouterLink}
                    theme="light"
                    layout="joined"
                    size="sm"
                    surface="none"
                    itemStyle="plain"
                    hoverEffect="glide"
                    indicator="pill"
                    collapse="never"
                    intro={false}
                    ariaLabel="Workspace quick navigation"
                  />
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <NotificationBell />
                <div className="hidden sm:block">
                  <ApiHealthBadge />
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 pt-4 pb-safe-nav sm:px-6 sm:pt-6 lg:p-8">
          <ErrorBoundary inline resetKey={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      {/* Floating Glass Pill Mobile Bottom Navigation */}
      <div className="cx-bottom-nav-offset pointer-events-none fixed inset-x-0 z-30 flex justify-center px-3 lg:hidden">
        <nav
          aria-label="Mobile quick workspace navigation"
          className="pointer-events-auto grid h-14 w-full max-w-md grid-cols-4 rounded-full border border-outline bg-surface/90 p-1 shadow-modal backdrop-blur-md"
        >
          <NavLink
            to="/rentals"
            className={({ isActive }) =>
              `flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isActive ? 'bg-primary text-on-primary shadow-card' : 'text-secondary-text hover:text-on-surface'
              }`
            }
          >
            <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">Rentals</span>
          </NavLink>
          <NavLink
            to="/services"
            className={({ isActive }) =>
              `flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isActive ? 'bg-primary text-on-primary shadow-card' : 'text-secondary-text hover:text-on-surface'
              }`
            }
          >
            <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">Services</span>
          </NavLink>
          <NavLink
            to="/dashboard/bookings"
            className={({ isActive }) =>
              `flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isActive ? 'bg-primary text-on-primary shadow-card' : 'text-secondary-text hover:text-on-surface'
              }`
            }
          >
            <CalendarCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">Bookings</span>
          </NavLink>
          <NavLink
            to="/dashboard"
            end
            className={({ isActive }) =>
              `flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isActive ? 'bg-primary text-on-primary shadow-card' : 'text-secondary-text hover:text-on-surface'
              }`
            }
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate">Overview</span>
          </NavLink>
        </nav>
      </div>
    </div>
  );
}
