import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Camera,
  CheckCircle2,
  Code2,
  Cpu,
  FlaskConical,
  Laptop,
  MessageSquare,
  Package,
  QrCode,
  Search,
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
import { Input } from '../components/ui/Input.jsx';
import { SectionHeading } from '../components/ui/SectionHeading.jsx';
import Stepper, { Step } from '../components/ui/Stepper.jsx';
import { ProductCard } from '../features/marketplace/components/ProductCard.jsx';
import {
  useCollegeStoreProducts,
  useMarketplaceProducts,
} from '../features/marketplace/marketplaceHooks.js';
import { useAuth } from '../hooks/useAuth.js';

const MODULES = [
  {
    to: '/buy?sellerType=STUDENT',
    icon: ShoppingBag,
    label: 'Buy Second-Hand',
    meta: 'Used gear from verified peers',
    tag: 'Peers',
  },
  {
    to: '/rent',
    icon: Package,
    label: 'Rent Equipment',
    meta: 'Date-locked academic & lab gear',
    tag: 'Rentals',
  },
  {
    to: '/college-store',
    icon: Store,
    label: 'College Store',
    meta: 'Brand-new official essentials',
    tag: 'Official',
  },
  {
    to: '/sell',
    icon: Tag,
    label: 'Sell Your Item',
    meta: 'List for sale, rent, or both',
    tag: 'Earn',
  },
  {
    to: '/services',
    icon: Briefcase,
    label: 'CampusX Skills',
    meta: 'Student micro-services & gigs',
    tag: 'Skills',
  },
  {
    to: '/dashboard/messages',
    icon: MessageSquare,
    label: 'Campus Chat',
    meta: 'Order-linked peer messaging',
    tag: 'Live',
  },
];

const CATEGORIES = [
  { label: 'Academic & Books', icon: BookOpen, to: '/buy?category=ACADEMIC' },
  { label: 'Engineering', icon: Cpu, to: '/buy?category=ENGINEERING' },
  { label: 'Electronics', icon: Laptop, to: '/buy?category=ELECTRONICS' },
  { label: 'Laboratory', icon: FlaskConical, to: '/buy?category=LABORATORY' },
  { label: 'Photography', icon: Camera, to: '/rent?category=PHOTOGRAPHY' },
  { label: 'Campus Merch', icon: Store, to: '/college-store' },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Verify Your Campus Email',
    description:
      'Register with your approved college email domain and submit Student ID verification so every participant stays campus-verified.',
  },
  {
    step: '02',
    title: 'Buy, Rent or Hire Skills',
    description:
      'Discover peer second-hand listings, Official College Store stock, conflict-free rental dates, or student micro-services.',
  },
  {
    step: '03',
    title: 'Test Mode Checkout & Deposit',
    description:
      'Reserve stock or rental slots using auditable Test Mode checkout and virtual refundable security deposit ledgers.',
  },
  {
    step: '04',
    title: 'QR Handover & Campus Review',
    description:
      'Verify on-campus pickup and return via one-time QR codes or short manual codes, then record transparent peer reviews.',
  },
];

const TRUST_PILLARS = [
  {
    icon: Users,
    title: 'Single-College Isolation',
    description:
      'Every listing, order, chat, and review is scoped strictly to your verified college domain and admin approval queue.',
  },
  {
    icon: Wallet,
    title: 'Auditable Deposit Ledger',
    description:
      'Integer-paise totals and refundable virtual security deposit holds with full history — zero real card or bank data stored.',
  },
  {
    icon: QrCode,
    title: 'Verified QR Handovers',
    description:
      'One-time pickup and return QR tokens plus short fallback codes protect item exchanges and resolve disputes fairly.',
  },
];

export function Home() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [searchMode, setSearchMode] = useState('buy');
  const [searchQuery, setSearchQuery] = useState('');
  const [walkthroughStep, setWalkthroughStep] = useState(1);

  const isVerifiedStudent =
    isAuthenticated &&
    user?.role === 'STUDENT' &&
    user?.accountStatus === 'ACTIVE' &&
    user?.isEmailVerified &&
    user?.verificationStatus === 'VERIFIED';

  const featuredQuery = useMarketplaceProducts(
    { mode: 'buy', sort: 'newest', page: 1, limit: 4 },
    { enabled: Boolean(isVerifiedStudent) }
  );
  const storeQuery = useCollegeStoreProducts(
    { listingType: 'ALL', sort: 'newest', page: 1, limit: 4 },
    { enabled: Boolean(isVerifiedStudent) }
  );

  const featuredProducts = featuredQuery.data?.data?.items || [];
  const storeProducts = storeQuery.data?.data?.items || [];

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
      {/* Editorial Hero Section */}
      <section className="overflow-x-clip border-b border-outline bg-surface py-10 sm:py-14 lg:py-16">
        <PageContainer>
          <div className="grid min-w-0 grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <AnimatedContent
              trigger="mount"
              distance={20}
              duration={0.5}
              stagger={0.05}
              className="flex min-w-0 flex-col gap-5 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="dark">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {user?.college?.name || 'Verified College Network'}
                </Badge>
                <span className="text-xs font-medium text-secondary-text">
                  Single-Campus Exclusive Marketplace
                </span>
              </div>

              <div className="space-y-3">
                <p className="font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-primary sm:text-5xl lg:text-[3.5rem]">
                  Your Campus. Your Marketplace.
                </p>
                <h1 className="font-body text-sm font-semibold tracking-wide text-secondary-text sm:text-base">
                  CampusX — Rent. Buy. Sell. Share. Earn. Connect.
                </h1>
              </div>

              <p className="max-w-xl text-sm leading-relaxed text-secondary-text sm:text-base">
                Discover student deals, rent academic essentials, shop official college products,
                and turn your skills into opportunities — all inside one verified campus platform.
              </p>

              {/* Unified Search & Mode Switcher */}
              <form
                onSubmit={handleSearchSubmit}
                className="min-w-0 rounded-2xl border border-outline bg-background/80 p-2.5 shadow-card backdrop-blur-md"
              >
                <div className="mb-2 flex flex-wrap gap-1 border-b border-outline pb-2">
                  {[
                    { key: 'buy', label: 'Buy Used & New' },
                    { key: 'rentals', label: 'Rent Gear' },
                    { key: 'store', label: 'College Store' },
                    { key: 'services', label: 'Skills' },
                  ].map((modeOpt) => (
                    <button
                      key={modeOpt.key}
                      type="button"
                      onClick={() => setSearchMode(modeOpt.key)}
                      className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        searchMode === modeOpt.key
                          ? 'bg-primary text-on-primary shadow-card'
                          : 'text-on-surface-variant hover:bg-surface hover:text-on-surface'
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
                          ? 'Search calculators, textbooks, lab kits...'
                          : searchMode === 'store'
                            ? 'Search Official College Store products...'
                            : searchMode === 'rentals'
                              ? 'Search DSLRs, Arduino kits, drafters...'
                              : 'Search PPT design, LaTeX formatting, editing...'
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

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                {isAuthenticated ? (
                  <>
                    <Button as={Link} to="/sell" variant="primary" size="lg" className="w-full sm:w-auto">
                      <Tag className="h-4 w-4" aria-hidden="true" />
                      Sell Your Item
                    </Button>
                    <Button as={Link} to="/rentals" variant="outline" size="lg" className="w-full sm:w-auto">
                      Browse Rentals
                    </Button>
                    <Button as={Link} to="/college-store" variant="ghost" size="lg" className="w-full sm:w-auto">
                      Official College Store
                    </Button>
                  </>
                ) : (
                  <>
                    <Button as={Link} to="/register" variant="primary" size="lg" className="w-full sm:w-auto">
                      Create Student Account
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button as={Link} to="/rentals" variant="outline" size="lg" className="w-full sm:w-auto">
                      Browse Rentals
                    </Button>
                    <Button as={Link} to="/college-store" variant="ghost" size="lg" className="w-full sm:w-auto">
                      Official College Store
                    </Button>
                  </>
                )}
              </div>
            </AnimatedContent>

            {/* Clean Architectural Showcase Column */}
            <div className="grid min-w-0 grid-cols-1 gap-3.5 rounded-2xl border border-outline bg-background bg-[radial-gradient(#d8d8d8_1px,transparent_1px)] p-4 [background-size:18px_18px] sm:grid-cols-2 sm:p-5 lg:col-span-5">
              <Link
                to="/buy?sellerType=STUDENT"
                className="cx-card-interactive group flex flex-col justify-between p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-outline bg-background text-primary transition-colors group-hover:bg-primary group-hover:text-on-primary">
                    <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <Badge variant="neutral">Used Gear</Badge>
                </div>
                <div className="mt-6 space-y-1">
                  <h2 className="font-title text-base font-bold text-on-surface">
                    Peer Marketplace
                  </h2>
                  <p className="text-xs leading-relaxed text-secondary-text">
                    Pre-owned textbooks, calculators &amp; dorm essentials from verified students.
                  </p>
                </div>
              </Link>

              <Link
                to="/college-store"
                className="group flex flex-col justify-between rounded-2xl border border-primary bg-primary p-5 text-on-primary shadow-card transition-all duration-state-change hover:-translate-y-0.5 hover:shadow-elevated"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white">
                    <Store className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    Official
                  </span>
                </div>
                <div className="mt-6 space-y-1">
                  <h2 className="font-title text-base font-bold text-white">
                    College Store
                  </h2>
                  <p className="text-xs leading-relaxed text-white/75">
                    Brand-new campus merchandise, lab coats &amp; authorized equipment loans.
                  </p>
                </div>
              </Link>

              <Link
                to="/rent"
                className="cx-card-interactive group flex items-center gap-3 p-4 sm:col-span-2"
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-outline bg-background text-primary transition-colors group-hover:bg-primary group-hover:text-on-primary">
                  <QrCode className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-title text-sm font-bold text-on-surface">
                    Smart Rentals &amp; Digital QR Handover
                  </p>
                  <p className="text-xs text-secondary-text">
                    Conflict-free dates • Virtual security deposit • One-time pickup &amp; return verification
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-secondary-text transition-transform group-hover:translate-x-0.5 group-hover:text-on-surface" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* Balanced 6-Module Discovery Grid (zero orphan wrap) */}
      <section className="border-b border-outline bg-background py-10 sm:py-12">
        <PageContainer>
          <SectionHeading
            eyebrow="Platform Modules"
            title="Everything Verified Peers Need in One Place"
            description="Jump directly into buying, renting, selling, or hiring campus talent."
          />

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {MODULES.map(({ to, icon: Icon, label, meta, tag }) => (
              <Link
                key={label}
                to={to}
                className="cx-card-interactive group flex flex-col justify-between p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-outline bg-background text-primary transition-colors duration-state-change group-hover:border-primary group-hover:bg-primary group-hover:text-on-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-md bg-background px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-secondary-text">
                    {tag}
                  </span>
                </div>
                <div className="mt-4 space-y-0.5">
                  <p className="font-title text-sm font-bold text-on-surface">{label}</p>
                  <p className="text-[11px] leading-snug text-secondary-text">{meta}</p>
                </div>
              </Link>
            ))}
          </div>
        </PageContainer>
      </section>

      {/* Popular Categories */}
      <section className="border-b border-outline bg-surface py-10 sm:py-12">
        <PageContainer>
          <SectionHeading
            eyebrow="Browse by Category"
            title="Popular Campus Essentials"
            actionLabel="View All Products"
            actionTo="/buy"
          />

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {CATEGORIES.map(({ label, icon: Icon, to }) => (
              <Link
                key={label}
                to={to}
                className="group flex items-center gap-3 rounded-xl border border-outline bg-background px-3.5 py-3.5 transition-all duration-state-change hover:-translate-y-0.5 hover:border-primary hover:bg-surface hover:shadow-card"
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-outline bg-surface text-on-surface transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-on-primary">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 truncate text-xs font-bold text-on-surface">{label}</span>
              </Link>
            ))}
          </div>
        </PageContainer>
      </section>

      {/* Conditional Real Featured Products (Verified Students only, zero fake data) */}
      {isVerifiedStudent && featuredProducts.length > 0 && (
        <section className="border-b border-outline bg-background py-10 sm:py-12">
          <PageContainer>
            <SectionHeading
              eyebrow="Live Campus Inventory"
              title="Available Products in Your College"
              description="Latest approved items listed by peers and your Official College Store."
              actionLabel="Shop All Products"
              actionTo="/buy"
            />
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {featuredProducts.map((item) => (
                <ProductCard key={item.id} item={item} preferenceMode="buy" />
              ))}
            </div>
          </PageContainer>
        </section>
      )}

      {/* Conditional Official College Store Highlights */}
      {isVerifiedStudent && storeProducts.length > 0 && (
        <section className="border-b border-outline bg-surface py-10 sm:py-12">
          <PageContainer>
            <SectionHeading
              eyebrow="Official College Store"
              title="Curated New Essentials & Authorized Loans"
              description="Directly managed by your campus store counter with clear order tracking."
              actionLabel="Visit Storefront"
              actionTo="/college-store"
            />
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {storeProducts.map((item) => (
                <ProductCard key={item.id} item={item} preferenceMode="buy" />
              ))}
            </div>
          </PageContainer>
        </section>
      )}

      {/* Dual Ecosystem Deep Dive: Rentals & CampusX Skills */}
      <section className="border-b border-outline bg-background py-12 sm:py-14">
        <PageContainer>
          <div className="grid min-w-0 gap-5 lg:grid-cols-2">
            <div className="cx-surface flex min-w-0 flex-col justify-between p-6 sm:p-8">
              <div>
                <Badge variant="neutral">Peer &amp; Store Rentals</Badge>
                <h2 className="mt-3 font-headline text-2xl font-bold text-on-surface">
                  Borrow What You Need, Share What Sits Idle
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-secondary-text">
                  From DSLR cameras for college fests to scientific calculators for semester exams,
                  reserve verified gear with transparent daily pricing and refundable virtual deposits.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-on-surface">
                  {[
                    'Half-open [start, end) booking slots prevent overlaps',
                    'Separate rental price & refundable virtual deposit display',
                    'One-time QR pickup & return handoff trail',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button as={Link} to="/rent" variant="primary" size="sm">
                  Explore Rentals
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button as={Link} to="/sell" variant="outline" size="sm">
                  List Your Gear
                </Button>
              </div>
            </div>

            <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-primary bg-primary p-6 text-on-primary shadow-card sm:p-8">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  CampusX Skills
                </span>
                <h2 className="mt-3 font-headline text-2xl font-bold text-white">
                  Hire Talented Students on Your Own Campus
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-white/75">
                  Need a polished presentation deck, event poster, video edit, or LaTeX thesis
                  formatting? Book peer freelancers with fixed prices and capped revisions.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-white/90">
                  {[
                    'Design, video editing, photography & web prototypes',
                    'Clear delivery timelines & revision allowances',
                    'Protected order-linked chat & private file delivery',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button
                  as={Link}
                  to="/services"
                  variant="outline"
                  size="sm"
                  className="border-white bg-white text-black hover:bg-white/90"
                >
                  Explore Services
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  as={Link}
                  to="/profile/services"
                  variant="ghost"
                  size="sm"
                  className="text-white hover:bg-white/10 hover:text-white"
                >
                  Become a Provider
                </Button>
              </div>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* How CampusX Works */}
      <section className="border-b border-outline bg-surface py-12 sm:py-14">
        <PageContainer>
          <SectionHeading
            eyebrow="How It Works"
            title="Four Simple Steps on Campus"
            description="Every transaction stays verified, auditable, and strictly within your college community."
          />

          <div className="mt-6">
            <Stepper
              theme="light"
              step={walkthroughStep}
              onStepChange={setWalkthroughStep}
              backButtonText="Previous"
              nextButtonText="Next Step"
              completeButtonText="Finish"
              width="100%"
              completedContent={
                <div className="flex flex-col justify-between gap-4 rounded-xl border border-outline bg-background p-5 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <h3 className="font-title text-base font-bold text-on-surface">
                      Ready to experience CampusX?
                    </h3>
                    <p className="text-xs text-secondary-text">
                      Sign up with your college email to buy, rent, sell, or offer services.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button as={Link} to="/register" variant="primary" size="sm">
                      Create Student Account
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setWalkthroughStep(1)}>
                      Replay Steps
                    </Button>
                  </div>
                </div>
              }
            >
              {HOW_IT_WORKS.map((item, idx) => {
                const StepIcon = [ShieldCheck, Search, Wallet, QrCode][idx] || CheckCircle2;
                return (
                  <Step
                    key={item.step}
                    title={item.title}
                    description={`Step ${item.step} of 04`}
                    icon={<StepIcon className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    <div className="rounded-xl border border-outline bg-background p-5">
                      <span className="inline-flex h-6 items-center rounded-md bg-primary px-2 text-[11px] font-bold tabular-nums text-on-primary">
                        Step {item.step}
                      </span>
                      <h3 className="mt-3 font-title text-lg font-bold text-on-surface">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-secondary-text">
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

      {/* Trust & Safety Pillars */}
      <section id="trust-safety" className="border-b border-outline bg-background py-12 sm:py-14">
        <PageContainer>
          <SectionHeading
            eyebrow="Trust & Governance"
            title="Built for Safe Campus Transactions"
          />

          <div className="mt-6 grid min-w-0 gap-4 lg:grid-cols-3">
            {TRUST_PILLARS.map(({ icon: Icon, title, description }) => (
              <div key={title} className="cx-surface p-6 transition-colors hover:border-primary/35">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-outline bg-background text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-title text-base font-bold text-on-surface">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-secondary-text">{description}</p>
              </div>
            ))}
          </div>
        </PageContainer>
      </section>

      {/* Final Editorial CTA */}
      <section className="bg-surface py-12 sm:py-14">
        <PageContainer>
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-primary bg-primary p-7 text-on-primary shadow-elevated sm:flex-row sm:items-center sm:p-10">
            <div className="max-w-xl space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/65">
                CampusX Community
              </p>
              <h2 className="font-headline text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Turn unused gear and campus skills into real value.
              </h2>
              <p className="text-sm leading-relaxed text-white/75">
                Join verified peers inside your college to save on essentials and earn responsibly.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
              <Button
                as={Link}
                to={isAuthenticated ? '/sell' : '/register'}
                variant="outline"
                size="lg"
                className="border-white bg-white text-black hover:bg-white/90"
              >
                {isAuthenticated ? 'List Your Product' : 'Get Started Free'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                as={Link}
                to="/buy"
                variant="ghost"
                size="lg"
                className="text-white hover:bg-white/10 hover:text-white"
              >
                Shop Marketplace
              </Button>
            </div>
          </div>
        </PageContainer>
      </section>
    </div>
  );
}
