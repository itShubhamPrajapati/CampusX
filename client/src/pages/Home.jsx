import { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarCheck,
  Camera,
  CheckCircle2,
  Code2,
  MessageSquare,
  Package,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Users,
  Wallet,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import AnimatedContent from '../components/ui/AnimatedContent.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import GlassIcons from '../components/ui/GlassIcons.jsx';
import { Input } from '../components/ui/Input.jsx';
import ShinyText from '../components/ui/ShinyText.jsx';
import StarBorder from '../components/ui/StarBorder.jsx';
import Stepper, { Step } from '../components/ui/Stepper.jsx';

const RENTAL_HIGHLIGHTS = [
  { icon: Camera, title: 'DSLR & Studio Gear', meta: 'Ideal for fests & media clubs' },
  { icon: CalendarCheck, title: 'Half-Open Date Engine', meta: 'Conflict-free [start, end) slots' },
  { icon: QrCode, title: 'QR Pickup & Return', meta: 'Verified on-campus handoff trail' },
];

const SERVICE_HIGHLIGHTS = [
  { icon: Code2, title: 'Technical & Lab Help', meta: 'Debugging, CAD, UI prototypes' },
  { icon: Sparkles, title: 'Creative & Academic', meta: 'Posters, pitch decks, editing' },
  { icon: CheckCircle2, title: 'Capped Revisions', meta: 'Clear delivery & revision flow' },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Verify Your Campus Email',
    description:
      'Register with an approved college email domain so every buyer, renter, and provider stays campus-verified.',
  },
  {
    step: '02',
    title: 'Browse Rentals or Services',
    description:
      'Search academic equipment by date range or discover peer micro-services offered by fellow students.',
  },
  {
    step: '03',
    title: 'Simulated Checkout & Deposit',
    description:
      'Reserve gear or order services through an auditable simulated payment and virtual security deposit ledger.',
  },
  {
    step: '04',
    title: 'QR Handoff & Campus Review',
    description:
      'Confirm item pickup and return via QR codes, release virtual deposits, and rate your campus experience.',
  },
];

export function Home() {
  const navigate = useNavigate();
  const [searchMode, setSearchMode] = useState('rentals');
  const [searchQuery, setSearchQuery] = useState('');
  const [walkthroughStep, setWalkthroughStep] = useState(1);

  function handleSearchSubmit(event) {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    const targetMap = {
      buy: '/buy',
      rentals: '/rent',
      store: '/college-store',
      services: '/services',
    };
    const target = targetMap[searchMode] || '/buy';
    const paramKey = searchMode === 'buy' || searchMode === 'store' ? 'search' : 'q';
    navigate(trimmed ? `${target}?${paramKey}=${encodeURIComponent(trimmed)}` : target);
  }

  return (
    <div className="w-full min-w-0 bg-background">
      {/* Stitch Hero Section (2-col on lg, clean single stack on mobile) */}
      <section className="overflow-x-clip border-b border-outline bg-surface py-8 sm:py-12 lg:py-16">
        <PageContainer>
          <div className="grid min-w-0 grid-cols-1 items-center gap-8 sm:gap-10 lg:grid-cols-12">
            <AnimatedContent
              trigger="mount"
              distance={28}
              duration={0.6}
              stagger={0.07}
              className="flex min-w-0 flex-col gap-5 lg:col-span-6"
            >
              <h1 className="font-display text-[1.875rem] font-bold leading-[1.15] tracking-tight text-on-surface sm:text-5xl sm:leading-[1.1]">
                <ShinyText
                  text="CampusX"
                  color="#000000"
                  shineColor="#ffffff"
                  speed={2.2}
                  delay={0.8}
                  shineWidth={38}
                  softness={0.8}
                  trigger="loop"
                />{' '}
                — Rent. Buy. Sell. Share. Earn. Connect.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-secondary-text sm:text-lg">
                Buy used peer gear, shop the Official College Store, rent lab &amp; media equipment,
                and hire verified campus talent in one hybrid college marketplace.
              </p>

              {/* Stitch Interactive Split Search Bar */}
              <form
                onSubmit={handleSearchSubmit}
                className="min-w-0 rounded-xl border border-outline bg-surface/90 p-2.5 shadow-card backdrop-blur-md"
              >
                <div className="mb-2 flex flex-wrap gap-1.5 border-b border-outline pb-2">
                  {[
                    { key: 'buy', label: 'Buy Used & New' },
                    { key: 'rentals', label: 'Rent Gear' },
                    { key: 'store', label: 'College Store' },
                    { key: 'services', label: 'CampusX Skills' },
                  ].map((modeOpt) => (
                    <button
                      key={modeOpt.key}
                      type="button"
                      onClick={() => setSearchMode(modeOpt.key)}
                      className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold tracking-wide transition-colors duration-state-change ${
                        searchMode === modeOpt.key
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                      }`}
                    >
                      {modeOpt.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="min-w-0 flex-1">
                    <Input
                      icon={Search}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        searchMode === 'buy'
                          ? 'Try "Textbooks", "Arduino Kit", or "Hoodie"...'
                          : searchMode === 'store'
                            ? 'Search Official College Store stock...'
                            : searchMode === 'rentals'
                              ? 'Try "Scientific Calculator", "DSLR", or "Lab Coat"...'
                              : 'Try "Presentation Design", "Python Tutoring", or "Video Edit"...'
                      }
                      aria-label="Search CampusX marketplace"
                    />
                  </div>
                  <Button type="submit" size="md" className="w-full sm:w-auto sm:px-6">
                    Explore
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </form>

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <StarBorder
                  as={Link}
                  to="/register"
                  theme="dark"
                  color="#ffffff"
                  trailColor="#a3a3a3"
                  backgroundColor="#000000"
                  textColor="#ffffff"
                  borderColor="rgba(255, 255, 255, 0.22)"
                  radius={10}
                  duration={4}
                  glow={0.45}
                  hover="lap"
                  className="w-full justify-center text-sm font-semibold shadow-card transition-transform active:scale-[0.99] sm:w-auto"
                >
                  Create Student Account
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </StarBorder>
                <Button as={Link} to="/dashboard" variant="outline" size="lg" className="w-full justify-center sm:w-auto">
                  View Student Dashboard
                </Button>
              </div>
            </AnimatedContent>

            {/* Showcase Bento Right Column */}
            <div className="grid min-w-0 grid-cols-1 gap-4 rounded-2xl border border-outline bg-background bg-[radial-gradient(#d4d4d4_1px,transparent_1px)] p-4 [background-size:16px_16px] sm:grid-cols-2 sm:p-5 lg:col-span-6">
              <div className="flex h-full min-w-0 flex-col justify-between rounded-xl border border-outline bg-surface p-5 shadow-card">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
                    <Package className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <Badge variant="success">Available</Badge>
                </div>
                <div className="mt-6 space-y-1">
                  <p className="text-xs font-semibold text-secondary-text">Academic &amp; Lab Gear</p>
                  <h2 className="font-title text-base font-bold text-on-surface">
                    Peer Equipment Rentals
                  </h2>
                  <p className="text-xs text-secondary-text">
                    Calendar-locked slots • Virtual deposit ledger
                  </p>
                </div>
                <div className="mt-4 border-t border-outline pt-3">
                  <Link
                    to="/rentals"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    Browse Rentals <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="flex min-w-0 flex-col gap-4">
                <div className="flex min-w-0 flex-col justify-between rounded-xl border border-outline bg-surface p-5 shadow-card">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-secondary-container text-on-secondary-container">
                      <Sparkles className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <Badge variant="indigo">CampusX Skills</Badge>
                  </div>
                  <div className="mt-4 space-y-1">
                    <h2 className="font-title text-base font-bold text-on-surface">
                      Student Micro-Services
                    </h2>
                    <p className="text-xs text-secondary-text">
                      Fixed prices • Structured delivery revisions
                    </p>
                  </div>
                </div>

                <div className="cx-glass flex min-w-0 items-center justify-between gap-3 rounded-xl p-4 shadow-card">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
                      <QrCode className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-on-surface">Digital QR Handover</p>
                      <p className="truncate text-[11px] text-secondary-text">
                        One-time pickup &amp; return verification
                      </p>
                    </div>
                  </div>
                  <Badge variant="info" className="shrink-0">CONFIRMED</Badge>
                </div>
              </div>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* Monochrome Ecosystem Navigation Dock */}
      <section className="overflow-x-clip border-b border-outline bg-background py-10">
        <PageContainer>
          <div className="mb-6 flex flex-col items-center text-center">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-secondary-text">
              Platform Modules
            </p>
            <h2 className="mt-1 font-headline text-xl font-bold text-on-surface sm:text-2xl">
              Everything Verified Peers Need in One Workspace
            </h2>
          </div>
          <div className="mt-2">
            <GlassIcons
              linkComponent={Link}
              items={[
                {
                  id: 'platform-buy',
                  to: '/buy',
                  icon: <ShoppingBag aria-hidden="true" />,
                  color: 'obsidian',
                  label: 'Buy Gear',
                },
                {
                  id: 'platform-rentals',
                  to: '/rent',
                  icon: <Package aria-hidden="true" />,
                  color: 'charcoal',
                  label: 'Rentals',
                },
                {
                  id: 'platform-store',
                  to: '/college-store',
                  icon: <Store aria-hidden="true" />,
                  color: 'graphite',
                  label: 'College Store',
                },
                {
                  id: 'platform-sell',
                  to: '/sell',
                  icon: <Tag aria-hidden="true" />,
                  color: 'slate',
                  label: 'Sell Used',
                },
                {
                  id: 'platform-services',
                  to: '/services',
                  icon: <Briefcase aria-hidden="true" />,
                  color: 'obsidian',
                  label: 'Skills',
                },
                {
                  id: 'platform-chat',
                  to: '/dashboard/messages',
                  icon: <MessageSquare aria-hidden="true" />,
                  color: 'charcoal',
                  label: 'Campus Chat',
                },
              ]}
              size={74}
              gap={44}
              columns={6}
              roundness={0.55}
              refraction={0.75}
              bevel={0.6}
              dispersion={0}
              frost={0.25}
              shine={0.85}
              tint="#e5e5e5"
              tintOpacity={0.22}
              iconColor="#ffffff"
              plate="tilt"
              tilt={24}
              hover="lift"
              parallax={1}
              labels="always"
              intro
              theme="light"
            />
          </div>
        </PageContainer>
      </section>

      {/* Hybrid Marketplace Channels & Recommended Categories */}
      <section className="border-b border-outline bg-background py-10 sm:py-12">
        <PageContainer>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-secondary-text">
                Four Ways to Transact on Campus
              </p>
              <h2 className="mt-1 font-headline text-2xl font-bold text-on-surface">
                Explore the Hybrid College Marketplace
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Academic & Books', q: 'ACADEMIC' },
                { label: 'Engineering', q: 'ENGINEERING' },
                { label: 'Electronics', q: 'ELECTRONICS' },
                { label: 'Laboratory', q: 'LABORATORY' },
                { label: 'Campus Merch', q: 'MERCHANDISE' },
              ].map((cat) => (
                <Link
                  key={cat.q}
                  to={`/buy?category=${cat.q}`}
                  className="rounded-full border border-outline bg-surface px-3 py-1 text-xs font-semibold text-on-surface transition-colors hover:border-primary hover:bg-primary hover:text-on-primary"
                >
                  {cat.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/buy?sellerType=STUDENT"
              className="cx-surface group flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5 hover:border-primary/50"
            >
              <div>
                <Badge variant="neutral">Second-Hand — Student Seller</Badge>
                <h3 className="mt-3 font-display text-base font-bold text-on-surface">
                  Buy Used From Peers
                </h3>
                <p className="mt-1 text-xs text-secondary-text">
                  Verified pre-owned textbooks, calculators, laptops, and dorm essentials.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-on-surface">
                Shop Peer Deals <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>

            <Link
              to="/college-store"
              className="cx-surface group flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5 hover:border-primary/50"
            >
              <div>
                <Badge variant="dark">NEW — Official College Store</Badge>
                <h3 className="mt-3 font-display text-base font-bold text-on-surface">
                  Official College Store
                </h3>
                <p className="mt-1 text-xs text-secondary-text">
                  Brand-new campus merchandise, lab coats, stationery, and authorized rental kits.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-on-surface">
                Visit Official Store <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>

            <Link
              to="/rentals"
              className="cx-surface group flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5 hover:border-primary/50"
            >
              <div>
                <Badge variant="neutral">Available for Rent</Badge>
                <h3 className="mt-3 font-display text-base font-bold text-on-surface">
                  Peer &amp; Store Rentals
                </h3>
                <p className="mt-1 text-xs text-secondary-text">
                  Rent cameras, Arduino kits, and gear by date with QR pickup &amp; return.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-on-surface">
                Explore Rentals <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>

            <Link
              to="/sell"
              className="cx-surface group flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5 hover:border-primary/50"
            >
              <div>
                <Badge variant="neutral">Student Seller Studio</Badge>
                <h3 className="mt-3 font-display text-base font-bold text-on-surface">
                  Sell or Rent Your Gear
                </h3>
                <p className="mt-1 text-xs text-secondary-text">
                  List your used academic equipment for sale, rent, or both in minutes.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-on-surface">
                Start Listing <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          </div>
        </PageContainer>
      </section>

      {/* Dual Marketplace Introduction */}
      <section className="py-12 sm:py-16">
        <PageContainer>
          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            {/* Rental Marketplace Card */}
            <div className="flex min-w-0 flex-col justify-between rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-8">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant="indigo">Peer-to-Peer Rentals</Badge>
                  <span className="text-xs font-medium text-secondary-text">Zero Overlap Engine</span>
                </div>
                <h2 className="mt-4 font-headline text-2xl font-bold text-on-surface">
                  Borrow What You Need, Share What Sits Idle
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-secondary-text">
                  From engineering calculators and Arduino kits to cameras and sports gear—students
                  rent directly from verified peers with atomic date-range checks and QR handoff.
                </p>

                <div className="mt-6 space-y-3">
                  {RENTAL_HIGHLIGHTS.map(({ icon: Icon, title, meta }) => (
                    <div
                      key={title}
                      className="flex items-center gap-3.5 rounded-lg border border-outline bg-background p-3"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-on-surface">{title}</p>
                        <p className="text-xs text-secondary-text">{meta}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6">
                <Button as={Link} to="/rentals" variant="secondary" size="sm">
                  Open Rental Marketplace
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            {/* Micro-Service Marketplace Card */}
            <div className="flex min-w-0 flex-col justify-between rounded-xl border border-outline bg-surface p-5 shadow-card sm:p-8">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant="success">Student Micro-Services</Badge>
                  <span className="text-xs font-medium text-secondary-text">Peer Talent Hub</span>
                </div>
                <h2 className="mt-4 font-headline text-2xl font-bold text-on-surface">
                  Monetize Campus Skills &amp; Get Project Help
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-secondary-text">
                  Offer or commission legitimate student services such as UI mockups, event posters,
                  coding walkthroughs, and photography with structured delivery milestones.
                </p>

                <div className="mt-6 space-y-3">
                  {SERVICE_HIGHLIGHTS.map(({ icon: Icon, title, meta }) => (
                    <div
                      key={title}
                      className="flex items-center gap-3.5 rounded-lg border border-outline bg-background p-3"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-success-container text-on-success-container">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-on-surface">{title}</p>
                        <p className="text-xs text-secondary-text">{meta}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6">
                <Button as={Link} to="/services" variant="outline" size="sm">
                  <Briefcase className="h-4 w-4" aria-hidden="true" />
                  Open Service Marketplace
                </Button>
              </div>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="overflow-x-clip border-y border-outline bg-surface py-12 sm:py-16">
        <PageContainer>
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="neutral">Workflow</Badge>
            <h2 className="mt-3 font-headline text-3xl font-bold text-on-surface">
              How CampusX Works
            </h2>
            <p className="mt-2 text-sm text-secondary-text">
              One verified student account lets you rent, lend, buy, and offer services seamlessly.
            </p>
          </div>

          <div className="mx-auto mt-8 flex w-full min-w-0 justify-center sm:mt-10">
            <Stepper
              step={walkthroughStep}
              onStepChange={setWalkthroughStep}
              onFinalStepCompleted={() => setWalkthroughStep(5)}
              orientation="vertical"
              theme="light"
              width={880}
              radius={20}
              backButtonText="Previous"
              nextButtonText="Next Step"
              completeButtonText="Finish Tour"
              completedContent={
                <div className="flex flex-col justify-between gap-4 rounded-xl border border-outline bg-background/90 p-5">
                  <div>
                    <Badge variant="neutral">Ready to Start</Badge>
                    <h3 className="mt-3 font-title text-lg font-bold text-on-surface">
                      Verified Campus Sharing, End to End
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-secondary-text">
                      Sign up with your college email to list idle academic gear, reserve rentals
                      with conflict-free dates, or offer technical and creative micro-services.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <StarBorder
                      as={Link}
                      to="/register"
                      theme="dark"
                      color="#ffffff"
                      trailColor="#a3a3a3"
                      backgroundColor="#000000"
                      textColor="#ffffff"
                      borderColor="rgba(255, 255, 255, 0.22)"
                      radius={10}
                      duration={4}
                      glow={0.45}
                      hover="lap"
                      className="text-xs font-semibold shadow-card"
                      style={{ padding: '0.625rem 1.125rem' }}
                    >
                      Create Student Account
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </StarBorder>
                    <Button as={Link} to="/rentals" variant="outline" size="sm">
                      Browse Rentals
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setWalkthroughStep(1)}
                    >
                      Replay Steps
                    </Button>
                  </div>
                </div>
              }
            >
              {HOW_IT_WORKS.map((item, index) => {
                const StepIcon = [ShieldCheck, Search, Wallet, QrCode][index] || CheckCircle2;
                return (
                  <Step
                    key={item.step}
                    title={item.title}
                    description={`Step ${item.step} of 04`}
                    icon={<StepIcon className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    <div className="rounded-xl border border-outline bg-background/85 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-7 items-center rounded-md bg-primary px-2.5 text-xs font-bold tabular-nums text-on-primary">
                          Step {item.step}
                        </span>
                        <span className="text-xs font-medium text-secondary-text">
                          CampusX Workflow
                        </span>
                      </div>
                      <h3 className="mt-4 font-title text-lg font-bold text-on-surface">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-secondary-text">
                        {item.description}
                      </p>
                    </div>
                  </Step>
                );
              })}
            </Stepper>
          </div>
        </PageContainer>
      </section>

      {/* Trust, Verification & Safety Pillars */}
      <section id="trust-safety" className="overflow-x-clip py-12 sm:py-16">
        <PageContainer>
          <AnimatedContent
            trigger="scroll"
            distance={36}
            duration={0.6}
            stagger={0.08}
            className="grid min-w-0 gap-6 lg:grid-cols-3"
          >
            <div className="min-w-0 rounded-xl border border-outline bg-surface p-6 shadow-card transition-colors hover:border-primary/35">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-outline bg-primary-container text-on-primary-container">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-title text-lg font-bold text-on-surface">
                College Domain Allowlist
              </h3>
              <p className="mt-1.5 text-sm text-secondary-text">
                Supports approved Indian college domains (not limited to .edu) with separate
                verification status and admin approval.
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-outline bg-surface p-6 shadow-card transition-colors hover:border-primary/35">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-outline bg-warning-container text-on-warning-container">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-title text-lg font-bold text-on-surface">
                Simulated Deposit Ledger
              </h3>
              <p className="mt-1.5 text-sm text-secondary-text">
                Academic demo payments and virtual security deposits stored in integer paise with a
                full audit trail—zero real card or bank data collected.
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-outline bg-surface p-6 shadow-card transition-colors hover:border-primary/35">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-outline bg-success-container text-on-success-container">
                <QrCode className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-title text-lg font-bold text-on-surface">
                QR Handover &amp; Peer Reviews
              </h3>
              <p className="mt-1.5 text-sm text-secondary-text">
                One-time pickup and return QR tokens verify every campus item exchange, backed by
                moderated transaction reviews and safety reporting.
              </p>
            </div>
          </AnimatedContent>
        </PageContainer>
      </section>
    </div>
  );
}
