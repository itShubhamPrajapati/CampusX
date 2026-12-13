import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  ChevronDown,
  Flag,
  Home,
  LogOut,
  Menu,
  Package,
  Receipt,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ApiHealthBadge } from '../components/common/ApiHealthBadge.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import GlassSurface from '../components/ui/GlassSurface.jsx';
import PillNav from '../components/ui/PillNav.jsx';
import { useAuth } from '../hooks/useAuth.js';

function PillRouterLink({ href, ...rest }) {
  return <Link to={href} {...rest} />;
}

const ADMIN_PILL_LINKS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/analytics', label: 'Analytics' },
  { href: '/admin/users', label: 'Directory' },
  { href: '/admin/disputes', label: 'Disputes' },
  { href: '/admin/transactions', label: 'Transactions' },
];

const ADMIN_SECTIONS = [
  {
    id: 'overview',
    heading: 'Overview & Insights',
    links: [
      { to: '/admin', label: 'Overview & Verifications', icon: ShieldCheck },
      { to: '/admin/analytics', label: 'Analytics & Charts', icon: BarChart3 },
      { to: '/admin/marketplace', label: 'Marketplace Insights', icon: TrendingUp },
    ],
  },
  {
    id: 'governance',
    heading: 'Governance & Moderation',
    links: [
      { to: '/admin/users', label: 'Student Directory', icon: Users },
      { to: '/admin/listings', label: 'Rental Moderation', icon: Package },
      { to: '/admin/services', label: 'Service Moderation', icon: Briefcase },
      { to: '/admin/transactions', label: 'Transactions Oversight', icon: Receipt },
      { to: '/admin/disputes', label: 'Dispute Resolution', icon: ShieldAlert },
      { to: '/admin/moderation', label: 'Reports & Moderation', icon: Flag },
    ],
  },
  {
    id: 'system',
    heading: 'System & Account',
    links: [
      { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
      { to: '/admin/settings', label: 'Platform Settings', icon: Settings },
      { to: '/profile', label: 'Admin Profile', icon: User },
      { to: '/', label: 'Public Home', icon: Home },
    ],
  },
];

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState(() => ({
    overview: true,
    governance: true,
    system: true,
  }));
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const drawerCloseBtnRef = useRef(null);
  const drawerTriggerRef = useRef(null);

  const sortedTargets = ADMIN_SECTIONS.flatMap((section) => section.links).sort(
    (a, b) => b.to.length - a.to.length
  );
  const activeRoute =
    sortedTargets.find((item) => {
      if (item.to === '/' || item.to === '/admin') {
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

  const collegeScopeLabel =
    user?.role === 'SUPER_ADMIN'
      ? 'Platform Scope'
      : user?.college?.name || 'College Admin';

  return (
    <div className="flex min-h-screen w-full min-w-0 bg-background text-on-background">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/55 backdrop-blur-sm lg:hidden"
          onClick={() => {
            setSidebarOpen(false);
            drawerTriggerRef.current?.focus();
          }}
          aria-hidden="true"
        />
      )}

      <aside
        id="admin-workspace-sidebar"
        aria-label="Admin sidebar"
        className={[
          'fixed inset-y-0 left-0 z-40 flex w-[264px] max-w-[85vw] shrink-0 flex-col bg-secondary text-on-secondary transition-transform duration-surface-enter lg:static lg:max-w-none lg:translate-x-0',
          sidebarOpen ? 'translate-x-0 shadow-modal' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-on-secondary/15 px-4">
          <Link
            to="/admin"
            onClick={() => setSidebarOpen(false)}
            className="inline-flex min-w-0 items-center gap-2.5 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary ring-1 ring-white/20">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="truncate font-title text-base font-extrabold text-on-secondary">
              CampusX <span className="font-semibold text-on-secondary/75">Admin</span>
            </span>
          </Link>
          <button
            ref={drawerCloseBtnRef}
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              drawerTriggerRef.current?.focus();
            }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-on-secondary/75 transition-colors hover:bg-on-secondary/10 hover:text-on-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white lg:hidden"
            aria-label="Close admin sidebar"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Admin sections"
          className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-4"
        >
          <div className="space-y-4">
            {ADMIN_SECTIONS.map((section) => {
              const isOpen = openGroups[section.id];
              return (
                <div key={section.id}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(section.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold uppercase tracking-wider text-on-secondary/60 transition-colors hover:text-on-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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
                                'flex min-h-[38px] items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
                                active
                                  ? 'bg-surface font-semibold text-primary shadow-card'
                                  : 'font-medium text-on-secondary/80 hover:bg-on-secondary/10 hover:text-on-secondary',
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

          <div className="mt-5 border-t border-on-secondary/15 pt-4">
            <div className="mb-3 rounded-xl border border-on-secondary/15 bg-on-secondary/5 px-3 py-2.5">
              <p className="truncate text-xs font-semibold text-on-secondary">
                {user?.fullName || 'Administrator'}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-on-secondary/65">
                {user?.role} • {collegeScopeLabel}
              </p>
            </div>
            <Button
              variant="outline"
              size="md"
              className="w-full border-on-secondary/25 bg-on-secondary/10 text-on-secondary hover:bg-on-secondary/20"
              onClick={handleLogout}
            >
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
                  to="/admin"
                  aria-label="CampusX Admin Home"
                  className="inline-flex min-w-0 items-center gap-2 rounded-full py-0.5 pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="truncate font-display text-sm font-extrabold tracking-tight text-on-surface">
                    CampusX Admin
                  </span>
                </Link>

                <span className="hidden truncate font-title text-sm font-bold text-on-surface lg:inline xl:hidden">
                  Admin &amp; Moderation Console
                </span>

                <div className="hidden min-w-0 xl:block">
                  <PillNav
                    items={ADMIN_PILL_LINKS}
                    activeHref={
                      ADMIN_PILL_LINKS.find((item) =>
                        item.href === '/admin'
                          ? pathname === '/admin'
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
                    ariaLabel="Admin quick navigation"
                  />
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Badge variant="neutral" className="hidden max-w-[180px] truncate md:inline-flex">
                  {collegeScopeLabel}
                </Badge>
                <div className="hidden sm:block">
                  <ApiHealthBadge />
                </div>
                <button
                  ref={drawerTriggerRef}
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-expanded={sidebarOpen}
                  aria-controls="admin-workspace-sidebar"
                  aria-label="Open admin sidebar"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline bg-surface text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </GlassSurface>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {user?.role === 'ADMIN' && !user?.collegeId && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-primary/40 bg-secondary-container px-4 py-3 text-sm text-on-secondary-container"
            >
              <strong className="font-semibold">Missing College Scope:</strong> Your administrator
              account does not have an assigned active college (`collegeId`). Admin endpoints deny
              unscoped requests with 403 until associated via `npm run repair:admin-college-scope`.
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
