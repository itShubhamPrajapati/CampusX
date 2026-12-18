import { useEffect, useRef, useState } from 'react';
import { Bell, GraduationCap, LogOut, Menu, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getPostAuthRoute, getVerificationBadgeMeta } from '../../features/auth/authUtils.js';
import { NotificationBell } from '../../features/notifications/NotificationBell.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { ApiHealthBadge } from '../common/ApiHealthBadge.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import PillNav from '../ui/PillNav.jsx';
import { PageContainer } from './PageContainer.jsx';

const BASE_NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/buy', label: 'Buy' },
  { href: '/rentals', label: 'Rentals' },
  { href: '/college-store', label: 'College Store' },
  { href: '/sell', label: 'Sell' },
  { href: '/services', label: 'Services' },
];

function PillRouterLink({ href, ...rest }) {
  return <Link to={href} {...rest} />;
}

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef(null);
  const mobileToggleRef = useRef(null);

  const workspaceRoute = getPostAuthRoute(user);
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const isVerifiedStudent =
    isAuthenticated &&
    user?.role === 'STUDENT' &&
    user?.accountStatus === 'ACTIVE' &&
    user?.isEmailVerified &&
    user?.verificationStatus === 'VERIFIED';
  const badgeMeta = getVerificationBadgeMeta(user);

  const navItems = isAuthenticated
    ? [
        ...BASE_NAV_LINKS,
        {
          href: workspaceRoute,
          label: isAdmin
            ? 'Admin'
            : user?.verificationStatus === 'VERIFIED'
              ? 'Dashboard'
              : 'Verification',
        },
        { href: '/profile', label: 'Profile' },
      ]
    : BASE_NAV_LINKS;

  const mobileMenuItems = isVerifiedStudent
    ? [...navItems, { href: '/dashboard/notifications', label: 'Notifications' }]
    : navItems;

  const isRouteActive = (href) => {
    if (href === '/') return pathname === '/';
    if (href === '/rentals') {
      return pathname === '/rentals' || pathname.startsWith('/rentals/') || pathname === '/rent';
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const activeHref = navItems.find((item) => isRouteActive(item.href))?.href ?? '';

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;

    function handlePointerDown(event) {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        mobileToggleRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  async function handleLogout() {
    setMobileMenuOpen(false);
    await logout();
    toast.success('Signed out.');
    navigate('/login');
  }

  return (
    <header className="sticky top-2.5 z-40 w-full min-w-0 py-2">
      <PageContainer>
        <div ref={mobileMenuRef} className="relative">
          <div className="flex min-w-0 items-center justify-between gap-2.5 rounded-full border border-outline bg-surface/85 px-2.5 py-1.5 shadow-card backdrop-blur-md md:rounded-none md:border-0 md:bg-transparent md:px-0 md:py-0 md:shadow-none md:backdrop-blur-none">
            {/* Mobile Brand Mark + Text */}
            <Link
              to="/"
              aria-label="CampusX Home"
              className="inline-flex min-w-0 items-center gap-2 rounded-full py-0.5 pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary shadow-card">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="truncate font-display text-sm font-extrabold tracking-tight text-on-surface">
                CampusX
              </span>
            </Link>

            {/* Desktop Pill Navigation */}
            <div className="hidden min-w-0 flex-1 md:block">
              <PillNav
                logo={<GraduationCap className="h-4 w-4" aria-hidden="true" />}
                logoAlt="CampusX Home"
                logoHref="/"
                items={navItems}
                activeHref={activeHref}
                linkComponent={PillRouterLink}
                theme="light"
                layout="split"
                size="md"
                surface="glass"
                itemStyle="pill"
                hoverEffect="glide"
                indicator="pill"
                collapse="auto"
                ariaLabel="Main navigation"
              />
            </div>

            {/* Right Utility Capsule */}
            <div className="flex shrink-0 items-center gap-1.5 md:gap-2 md:rounded-full md:border md:border-outline md:bg-surface/80 md:px-2.5 md:py-1.5 md:shadow-card md:backdrop-blur-md">
              <div className="hidden xl:block">
                <ApiHealthBadge />
              </div>

              {isAuthenticated ? (
                <>
                  <NotificationBell popoverClassName="-right-12 md:right-0" />
                  <div className="hidden lg:block">
                    <Badge variant={badgeMeta.variant}>{badgeMeta.label}</Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="hidden rounded-full md:inline-flex"
                    onClick={handleLogout}
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden lg:inline">Logout</span>
                  </Button>
                </>
              ) : (
                <div className="hidden items-center gap-1.5 md:flex">
                  <Button
                    as={Link}
                    to="/login"
                    variant="ghost"
                    size="sm"
                    className="rounded-full"
                  >
                    Login
                  </Button>
                  <Button
                    as={Link}
                    to="/register"
                    variant="primary"
                    size="sm"
                    className="rounded-full"
                  >
                    Join Campus
                  </Button>
                </div>
              )}

              <button
                ref={mobileToggleRef}
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-menu"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline bg-surface text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
              >
                {mobileMenuOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile Hamburger Menu */}
          {mobileMenuOpen && (
            <nav
              id="mobile-nav-menu"
              aria-label="Mobile navigation"
              className="cx-glass absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl bg-surface/95 p-2 shadow-modal md:hidden"
            >
              {isAuthenticated && (
                <div className="mb-1.5 flex items-center justify-between gap-2 rounded-xl border border-outline bg-background/80 px-3 py-2">
                  <span className="min-w-0 truncate text-xs font-semibold text-on-surface">
                    {user?.fullName || user?.email || 'Campus Member'}
                  </span>
                  <Badge variant={badgeMeta.variant} className="shrink-0">
                    {badgeMeta.label}
                  </Badge>
                </div>
              )}

              <ul className="space-y-1">
                {mobileMenuItems.map((item) => {
                  const active = isRouteActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        to={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        aria-current={active ? 'page' : undefined}
                        className={[
                          'flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          active
                            ? 'bg-primary font-semibold text-on-primary shadow-card'
                            : 'text-on-surface hover:bg-surface-container-low',
                        ].join(' ')}
                      >
                        <span>{item.label}</span>
                        {item.href === '/dashboard/notifications' && (
                          <Bell className="h-4 w-4 opacity-75" aria-hidden="true" />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-2 border-t border-outline pt-2">
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Logout</span>
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2 p-1">
                    <Button
                      as={Link}
                      to="/login"
                      variant="outline"
                      size="md"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Login
                    </Button>
                    <Button
                      as={Link}
                      to="/register"
                      variant="primary"
                      size="md"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Join Campus
                    </Button>
                  </div>
                )}
              </div>
            </nav>
          )}
        </div>
      </PageContainer>
    </header>
  );
}
