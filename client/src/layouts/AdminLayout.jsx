import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Briefcase,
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
  Store,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ApiHealthBadge } from '../components/common/ApiHealthBadge.jsx';
import { ErrorBoundary } from '../components/common/ErrorBoundary.jsx';
import BranchedMenu from '../components/ui/BranchedMenu.jsx';
import { Button } from '../components/ui/Button.jsx';
import PillNav from '../components/ui/PillNav.jsx';
import { useAuth } from '../hooks/useAuth.js';

function PillRouterLink({ href, ...rest }) {
  return <Link to={href} {...rest} />;
}

const ADMIN_PILL_LINKS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/college-store', label: 'College Store' },
  { href: '/admin/analytics', label: 'Analytics' },
  { href: '/admin/listings', label: 'Moderation' },
  { href: '/admin/transactions', label: 'Transactions' },
];

const ADMIN_SECTIONS = [
  {
    heading: 'Overview & Insights',
    links: [
      { to: '/admin', label: 'Overview & Verifications', icon: ShieldCheck },
      { to: '/admin/college-store', label: 'Official College Store', icon: Store },
      { to: '/admin/analytics', label: 'Analytics & Charts', icon: BarChart3 },
      { to: '/admin/marketplace', label: 'Marketplace Insights', icon: TrendingUp },
    ],
  },
  {
    heading: 'Governance & Moderation',
    links: [
      { to: '/admin/users', label: 'Student Directory', icon: Users },
      { to: '/admin/listings', label: 'Marketplace Moderation', icon: Package },
      { to: '/admin/services', label: 'Service Moderation', icon: Briefcase },
      { to: '/admin/transactions', label: 'Transactions Oversight', icon: Receipt },
      { to: '/admin/disputes', label: 'Dispute Resolution', icon: ShieldAlert },
      { to: '/admin/moderation', label: 'Reports & Moderation', icon: Flag },
      { to: '/admin/privacy', label: 'Privacy & DPDP Compliance', icon: ShieldCheck },
    ],
  },
  {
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

  const branchedSections = ADMIN_SECTIONS.map((section) => ({
    label: section.heading,
    children: section.links.map(({ to, label, icon: Icon }) => ({
      value: to,
      to,
      label,
      icon: <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />,
    })),
  }));

  const sortedTargets = ADMIN_SECTIONS.flatMap((section) => section.links).sort(
    (a, b) => b.to.length - a.to.length,
  );
  const activeRoute =
    sortedTargets.find((item) => {
      if (item.to === '/' || item.to === '/admin') {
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
          className="fixed inset-0 z-30 bg-secondary/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="admin-workspace-sidebar"
        aria-label="Admin workspace sidebar"
        className={[
          'fixed inset-y-0 left-0 z-40 flex w-[272px] max-w-[85vw] shrink-0 flex-col bg-secondary text-on-secondary transition-transform duration-surface-enter lg:static lg:max-w-none lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="flex h-16 items-center justify-between border-b border-on-secondary/15 px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-on-primary">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-title text-base font-extrabold text-on-secondary">
              CampusX <span className="text-on-secondary/75">Admin</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-on-secondary/70 hover:bg-on-secondary/10 lg:hidden"
            aria-label="Close admin sidebar"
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
            color="#f5f5f5"
            accentColor="#ffffff"
            lineColor="#3f3f46"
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

          <div className="border-t border-on-secondary/15 pt-4">
            <div className="mb-3 px-3">
              <p className="truncate text-xs font-semibold text-on-secondary">{user?.fullName}</p>
              <p className="truncate text-[11px] text-on-secondary/65">{user?.role}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full border-on-secondary/25 bg-on-secondary/10 text-on-secondary hover:bg-on-secondary/20"
              onClick={handleLogout}
            >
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
                  aria-controls="admin-workspace-sidebar"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline bg-surface text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
                  aria-label="Open admin sidebar"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="truncate font-title text-sm font-bold text-on-surface sm:text-base xl:hidden">
                  Admin &amp; Moderation Console
                </p>
                <div className="hidden xl:block">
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
              <div className="shrink-0">
                <ApiHealthBadge />
              </div>
            </div>
          </div>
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
          <ErrorBoundary inline resetKey={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
