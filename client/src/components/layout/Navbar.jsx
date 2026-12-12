import { GraduationCap, LogOut } from 'lucide-react';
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
  { href: '/rentals', label: 'Rentals' },
  { href: '/services', label: 'Services' },
];

function PillRouterLink({ href, ...rest }) {
  return <Link to={href} {...rest} />;
}

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const workspaceRoute = getPostAuthRoute(user);
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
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

  const activeHref =
    navItems.find((item) => {
      if (item.href === '/') return pathname === '/';
      return pathname === item.href || pathname.startsWith(`${item.href}/`);
    })?.href ?? '';

  async function handleLogout() {
    await logout();
    toast.success('Signed out.');
    navigate('/login');
  }

  return (
    <header className="sticky top-2.5 z-40 py-2">
      <PageContainer>
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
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

          <div className="flex shrink-0 items-center gap-2 rounded-full border border-outline bg-surface/80 px-2.5 py-1.5 shadow-card backdrop-blur-md">
            <div className="hidden lg:block">
              <ApiHealthBadge />
            </div>
            {isAuthenticated ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <NotificationBell />
                <div className="hidden sm:block">
                  <Badge variant={badgeMeta.variant}>{badgeMeta.label}</Badge>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  onClick={handleLogout}
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Logout</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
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
          </div>
        </div>
      </PageContainer>
    </header>
  );
}
