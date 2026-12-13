import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  CalendarCheck,
  ChevronDown,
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
  User,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ApiHealthBadge } from '../components/common/ApiHealthBadge.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import GlassSurface from '../components/ui/GlassSurface.jsx';
import PillNav from '../components/ui/PillNav.jsx';
import { getVerificationBadgeMeta } from '../features/auth/authUtils.js';
import { NotificationBell } from '../features/notifications/NotificationBell.jsx';
import { useAuth } from '../hooks/useAuth.js';

function PillRouterLink({ href, ...rest }) {
  return <Link to={href} {...rest} />;
}

const WORKSPACE_PILL_LINKS = [
  { href: '/dashboard', label: 'Overview' },
  { href: '/rentals', label: 'Rentals' },
  { href: '/dashboard/bookings', label: 'Bookings' },
  { href: '/dashboard/service-orders', label: 'Orders' },
  { href: '/dashboard/messages', label: 'Messages' },
  { href: '/dashboard/notifications', label: 'Notifications' },
];

const SIDEBAR_SECTIONS = [
  {
    id: 'marketplace',
    heading: 'Marketplace',
    links: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/rentals', label: 'Browse Rentals', icon: Package },
      { to: '/services', label: 'Browse Services', icon: Briefcase },
    ],
  },
  {
    id: 'activity',
    heading: 'My Activity',
    links: [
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
    id: 'account',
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
      { to: '/', label: 'Public Home', icon: Home, end: true },
    ],
  },
];

export function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState(() => ({
    marketplace: true,
    activity: true,
    account: true,
  }));
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const drawerCloseBtnRef = useRef(null);
  const drawerTriggerRef = useRef(null);
  const badgeMeta = getVerificationBadgeMeta(user);

  const sortedTargets = SIDEBAR_SECTIONS.flatMap((section) => section.links).sort(
    (a, b) => b.to.length - a.to.length
  );
  const activeRoute =
    sortedTargets.find((item) => {
      if (item.to === '/' || item.to === '/dashboard') {
        return pathname === item.to;
      }
      return pathname === item.to || pathname.startsWith(`${item.to}/`);
    })?.to ?? '';

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      drawerCloseBtnRef.current?.focus();
    }, 0);

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSidebarOpen(false);
        drawerTriggerRef.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebarOpen]);

  function toggleGroup(id) {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleLogout() {
    setSidebarOpen(false);
    await logout();
    toast.success('Signed out.');
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen w-full min-w-0 bg-background text-on-background">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={() => {
            setSidebarOpen(false);
            drawerTriggerRef.current?.focus();
          }}
          aria-hidden="true"
        />
      )}

      <aside
        id="student-workspace-sidebar"
        aria-label="Student workspace sidebar"
        className={[
          'fixed inset-y-0 left-0 z-40 flex w-[264px] max-w-[85vw] shrink-0 flex-col border-r border-outline bg-surface/95 backdrop-blur-md transition-transform duration-surface-enter lg:static lg:max-w-none lg:translate-x-0 lg:bg-surface lg:backdrop-blur-none',
          sidebarOpen ? 'translate-x-0 shadow-modal' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-outline px-4">
          <Link
            to="/"
            onClick={() => setSidebarOpen(false)}
            className="inline-flex min-w-0 items-center gap-2.5 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="truncate font-title text-base font-extrabold text-on-surface">
              Campus<span className="text-primary">X</span>
            </span>
          </Link>
          <button
            ref={drawerCloseBtnRef}
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              drawerTriggerRef.current?.focus();
            }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Student sections"
          className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-4"
        >
          <div className="space-y-4">
            {SIDEBAR_SECTIONS.map((section) => {
              const isOpen = openGroups[section.id];
              return (
                <div key={section.id}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(section.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold uppercase tracking-wider text-secondary-text transition-colors hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span>{section.heading}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${
                        isOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <ul className="mt-1 space-y-0.5">
                      {section.links.map(({ to, label, icon: Icon }) => {
                        const active = activeRoute === to;
                        return (
                          <li key={to}>
                            <Link
                              to={to}
                              onClick={() => setSidebarOpen(false)}
                              aria-current={active ? 'page' : undefined}
                              className={[
                                'flex min-h-[38px] items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                                active
                                  ? 'bg-primary font-semibold text-on-primary shadow-card'
                                  : 'font-medium text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
                              ].join(' ')}
                            >
                              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span className="truncate">{label}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-5 border-t border-outline pt-4">
            <div className="mb-3 rounded-xl border border-outline bg-background px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-xs font-semibold text-on-surface">
                  {user?.fullName || 'Student'}
                </p>
                <Badge variant={badgeMeta.variant} className="shrink-0">
                  {badgeMeta.label}
                </Badge>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-secondary-text">{user?.email}</p>
            </div>
            <Button variant="outline" size="md" className="w-full" onClick={handleLogout}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Logout
            </Button>
          </div>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-2.5 z-20 mx-3 mt-2.5 sm:mx-6">
          <GlassSurface
            width="100%"
            height="auto"
            borderRadius={999}
            refraction={false}
            backgroundOpacity={0.82}
            saturation={0}
            redOffset={0}
            greenOffset={0}
            blueOffset={0}
            style={{ overflow: 'visible' }}
            className="border border-outline shadow-card [&_.glass-surface__content]:!block [&_.glass-surface__content]:!p-0"
          >
            <div className="flex h-14 min-w-0 items-center justify-between gap-2.5 px-3 sm:px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <Link
                  to="/"
                  aria-label="CampusX Home"
                  className="inline-flex min-w-0 items-center gap-2 rounded-full py-0.5 pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                    <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="truncate font-display text-sm font-extrabold tracking-tight text-on-surface">
                    CampusX
                  </span>
                </Link>

                <span className="hidden truncate font-title text-sm font-bold text-on-surface lg:inline xl:hidden">
                  Student Workspace
                </span>

                <div className="hidden min-w-0 xl:block">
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

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <div className="hidden sm:block">
                  <ApiHealthBadge />
                </div>
                <NotificationBell popoverClassName="-right-12 lg:right-0" />
                <button
                  ref={drawerTriggerRef}
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-expanded={sidebarOpen}
                  aria-controls="student-workspace-sidebar"
                  aria-label="Open sidebar"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline bg-surface text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </GlassSurface>
        </header>

        <main className="min-w-0 flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Floating Glass Pill Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick workspace navigation"
        className="fixed inset-x-3 bottom-3 z-20 mx-auto grid h-14 max-w-md grid-cols-4 rounded-full border border-outline bg-surface/90 p-1 shadow-modal backdrop-blur-md lg:hidden"
      >
        <NavLink
          to="/rentals"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isActive
                ? 'bg-primary text-on-primary shadow-card'
                : 'text-secondary-text hover:text-on-surface'
            }`
          }
        >
          <Package className="h-4 w-4" aria-hidden="true" />
          <span>Rentals</span>
        </NavLink>
        <NavLink
          to="/services"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isActive
                ? 'bg-primary text-on-primary shadow-card'
                : 'text-secondary-text hover:text-on-surface'
            }`
          }
        >
          <Briefcase className="h-4 w-4" aria-hidden="true" />
          <span>Services</span>
        </NavLink>
        <NavLink
          to="/dashboard/bookings"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isActive
                ? 'bg-primary text-on-primary shadow-card'
                : 'text-secondary-text hover:text-on-surface'
            }`
          }
        >
          <CalendarCheck className="h-4 w-4" aria-hidden="true" />
          <span>Bookings</span>
        </NavLink>
        <NavLink
          to="/dashboard"
          end
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isActive
                ? 'bg-primary text-on-primary shadow-card'
                : 'text-secondary-text hover:text-on-surface'
            }`
          }
        >
          <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
          <span>Overview</span>
        </NavLink>
      </nav>
    </div>
  );
}
