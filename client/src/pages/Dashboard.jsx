import {
  Briefcase,
  CalendarCheck,
  MessageSquare,
  Package,
  PlusCircle,
  Shield,
  ShieldCheck,
  Star,
  User,
  Wallet,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import AnimatedContent from '../components/ui/AnimatedContent.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import GlassIcons from '../components/ui/GlassIcons.jsx';
import GlassSurface from '../components/ui/GlassSurface.jsx';
import { formatAcademicYear } from '../features/auth/authUtils.js';
import { useAuth } from '../hooks/useAuth.js';

const ROLE_CAPABILITIES = [
  {
    icon: Package,
    title: 'Renter & Item Owner',
    description: 'Rent academic & campus gear from verified peers or list your own equipment.',
  },
  {
    icon: Briefcase,
    title: 'Service Buyer & Provider',
    description: 'Commission student micro-services or publish creative & tech gigs with clear revisions.',
  },
  {
    icon: Wallet,
    title: 'Simulated Deposit Ledger',
    description: 'Transparent booking totals and refundable virtual security deposit tracking.',
  },
  {
    icon: ShieldCheck,
    title: 'Campus Verification',
    description: 'Verified college email and administrator Student ID approval active.',
  },
];

export function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="space-y-6 cx-enter">
      <GlassSurface
        width="100%"
        height="auto"
        borderRadius={12}
        refraction={false}
        backgroundOpacity={0.82}
        saturation={0}
        redOffset={0}
        greenOffset={0}
        blueOffset={0}
        className="border border-outline shadow-card [&_.glass-surface__content]:!block [&_.glass-surface__content]:!p-0"
      >
        <div className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">Verified Student Account</Badge>
              {user?.studentId && (
                <span className="rounded-md bg-background px-2 py-0.5 font-mono text-xs font-medium text-secondary-text">
                  {user.studentId}
                </span>
              )}
            </div>
            <h2 className="mt-2.5 font-headline text-2xl font-bold text-on-surface">
              Welcome to Your Student Workspace{user?.fullName ? `, ${user.fullName}` : ''}
            </h2>
            <p className="mt-1 text-sm text-secondary-text">
              {user?.college?.name ? `${user.college.name} • ` : ''}
              {user?.department ? `${user.department} • ` : ''}
              {formatAcademicYear(user?.academicYear)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button as={Link} to="/dashboard/bookings" variant="primary" size="sm">
              My Bookings
            </Button>
            <Button as={Link} to="/dashboard/service-orders" variant="primary" size="sm">
              My Service Orders
            </Button>
            <Button as={Link} to="/dashboard/services" variant="outline" size="sm">
              My Services
            </Button>
            <Button as={Link} to="/services" variant="outline" size="sm">
              Browse Services
            </Button>
            <Button as={Link} to="/rentals" variant="outline" size="sm">
              Browse Rentals
            </Button>
            <Button as={Link} to="/profile" variant="ghost" size="sm">
              <User className="h-4 w-4" aria-hidden="true" />
              Profile
            </Button>
          </div>
        </div>
      </GlassSurface>

      <AnimatedContent
        trigger="mount"
        distance={20}
        duration={0.5}
        stagger={0.06}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {ROLE_CAPABILITIES.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="rounded-xl border border-outline bg-surface/80 p-5 shadow-card backdrop-blur-md transition-colors duration-state-change hover:border-outline-variant"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-outline bg-primary-container text-on-primary-container">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 font-title text-sm font-bold text-on-surface">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-secondary-text">{description}</p>
          </div>
        ))}
      </AnimatedContent>

      <div className="rounded-xl border border-outline bg-surface/80 p-6 shadow-card backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline pb-4">
          <div>
            <h3 className="font-title text-lg font-bold text-on-surface">
              Quick Campus Actions
            </h3>
            <p className="mt-1 text-xs text-secondary-text">
              All timestamps display in Asia/Kolkata (IST) within your verified campus scope.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button as={Link} to="/dashboard/listings/new" variant="outline" size="sm">
              List a Rental Item
            </Button>
            <Button as={Link} to="/dashboard/services/new" variant="outline" size="sm">
              Offer a Micro-Service
            </Button>
            <Button as={Link} to="/dashboard/messages" variant="outline" size="sm">
              Open Messages
            </Button>
            <Button as={Link} to="/dashboard/transactions" variant="ghost" size="sm">
              Transaction History
            </Button>
          </div>
        </div>

        <div className="mt-6">
          <GlassIcons
            items={[
              {
                id: 'dash-add-rental',
                icon: <PlusCircle aria-hidden="true" />,
                color: 'obsidian',
                label: 'Add Item',
                onClick: () => navigate('/dashboard/listings/new'),
              },
              {
                id: 'dash-post-service',
                icon: <Briefcase aria-hidden="true" />,
                color: 'charcoal',
                label: 'Post Skill',
                onClick: () => navigate('/dashboard/services/new'),
              },
              {
                id: 'dash-bookings',
                icon: <CalendarCheck aria-hidden="true" />,
                color: 'graphite',
                label: 'Bookings',
                onClick: () => navigate('/dashboard/bookings'),
              },
              {
                id: 'dash-deposits',
                icon: <Shield aria-hidden="true" />,
                color: 'ash',
                label: 'Deposits',
                onClick: () => navigate('/dashboard/deposits'),
              },
              {
                id: 'dash-messages',
                icon: <MessageSquare aria-hidden="true" />,
                color: 'slate',
                label: 'Messages',
                onClick: () => navigate('/dashboard/messages'),
              },
              {
                id: 'dash-reviews',
                icon: <Star aria-hidden="true" />,
                color: 'silver',
                label: 'Reviews',
                onClick: () => navigate('/dashboard/reviews'),
              },
            ]}
            size={64}
            gap={38}
            columns={6}
            roundness={0.55}
            refraction={0.7}
            bevel={0.6}
            dispersion={0}
            frost={0.2}
            shine={0.85}
            tint="#ffffff"
            tintOpacity={0.42}
            iconColor="#111111"
            plate="offset"
            spread={0.45}
            hover="press"
            labels="always"
            theme="light"
          />
        </div>
      </div>
    </div>
  );
}
