import { GraduationCap, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from './PageContainer.jsx';

export function Footer() {
  return (
    <footer className="w-full min-w-0 border-t border-outline bg-surface/80 backdrop-blur-md">
      <PageContainer className="py-6 sm:py-8 md:py-10">
        <div className="grid min-w-0 gap-5 md:grid-cols-3 md:gap-8">
          <div className="min-w-0">
            <Link to="/" className="inline-flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-on-primary">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-title text-base font-extrabold text-on-surface">
                Campus<span className="text-primary">X</span>
              </span>
            </Link>
            <p className="mt-2 max-w-xs text-xs leading-relaxed text-secondary-text sm:mt-3 sm:text-sm">
              College-exclusive hybrid marketplace to buy used gear, shop the Official College
              Store, rent equipment, and book student micro-services.
            </p>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-4 text-xs sm:text-sm">
            <div className="min-w-0 space-y-1.5">
              <p className="font-semibold text-on-surface">Marketplace</p>
              <ul className="space-y-1 text-secondary-text sm:space-y-1.5">
                <li>
                  <Link to="/buy" className="inline-block py-0.5 transition-colors hover:text-primary">
                    Buy Products
                  </Link>
                </li>
                <li>
                  <Link to="/rentals" className="inline-block py-0.5 transition-colors hover:text-primary">
                    Rental Items
                  </Link>
                </li>
                <li>
                  <Link to="/college-store" className="inline-block py-0.5 transition-colors hover:text-primary">
                    Official College Store
                  </Link>
                </li>
                <li>
                  <Link to="/sell" className="inline-block py-0.5 transition-colors hover:text-primary">
                    Sell an Item
                  </Link>
                </li>
                <li>
                  <Link to="/services" className="inline-block py-0.5 transition-colors hover:text-primary">
                    CampusX Skills
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="inline-block py-0.5 transition-colors hover:text-primary">
                    Student Dashboard
                  </Link>
                </li>
              </ul>
            </div>

            <div className="min-w-0 space-y-1.5">
              <p className="font-semibold text-on-surface">Account</p>
              <ul className="space-y-1 text-secondary-text sm:space-y-1.5">
                <li>
                  <Link to="/login" className="inline-block py-0.5 hover:text-primary">
                    Student Login
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="inline-block py-0.5 hover:text-primary">
                    Register Account
                  </Link>
                </li>
                <li>
                  <Link to="/admin" className="inline-block py-0.5 hover:text-primary">
                    Admin Console
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="inline-block py-0.5 hover:text-primary">
                    Privacy Notice (DPDP)
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard/privacy" className="inline-block py-0.5 hover:text-primary">
                    Privacy Center
                  </Link>
                </li>
                <li>
                  <Link to="/help" className="inline-block py-0.5 hover:text-primary">
                    Help Center
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="min-w-0 rounded-xl border border-outline bg-background p-3 text-xs text-secondary-text sm:p-4">
            <div className="flex items-center gap-2 font-semibold text-on-surface">
              <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Academic Demonstration Notice
            </div>
            <p className="mt-1.5 leading-relaxed">
              CampusX uses simulated checkout and virtual security deposit ledgers for BSc
              Computer Science demonstration. No real bank transfers or card credentials are
              collected.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col items-start justify-between gap-1.5 border-t border-outline pt-4 text-xs text-secondary-text sm:flex-row sm:items-center md:mt-8 md:pt-6">
          <p>© {new Date().getFullYear()} CampusX — Rent. Buy. Sell. Share. Earn. Connect.</p>
          <p>Verified Campus Network • Timezone Display: Asia/Kolkata</p>
        </div>
      </PageContainer>
    </footer>
  );
}

