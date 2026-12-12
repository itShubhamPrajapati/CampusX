import { GraduationCap, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from './PageContainer.jsx';

export function Footer() {
  return (
    <footer className="border-t border-outline bg-surface/80 backdrop-blur-md">
      <PageContainer className="py-10">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <Link to="/" className="inline-flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-on-primary">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-title text-base font-extrabold text-on-surface">
                Campus<span className="text-primary">X</span>
              </span>
            </Link>
            <p className="mt-3 max-w-xs text-sm text-secondary-text">
              College-exclusive peer-to-peer equipment rental and student micro-service
              marketplace.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="space-y-2">
              <p className="font-semibold text-on-surface">Marketplace</p>
              <ul className="space-y-1.5 text-secondary-text">
                <li>
                  <Link to="/rentals" className="hover:text-primary">
                    Rental Items
                  </Link>
                </li>
                <li>
                  <Link to="/services" className="hover:text-primary">
                    Micro-Services
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="hover:text-primary">
                    Student Dashboard
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-on-surface">Access</p>
              <ul className="space-y-1.5 text-secondary-text">
                <li>
                  <Link to="/login" className="hover:text-primary">
                    Student Login
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-primary">
                    Register Account
                  </Link>
                </li>
                <li>
                  <Link to="/admin" className="hover:text-primary">
                    Admin Console
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="rounded-xl border border-outline bg-background p-4 text-xs text-secondary-text">
            <div className="flex items-center gap-2 font-semibold text-on-surface">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Academic Demonstration Notice
            </div>
            <p className="mt-1.5 leading-relaxed">
              CampusX uses simulated checkout and virtual security deposit ledgers for BSc
              Computer Science demonstration. No real bank transfers or card credentials are
              collected.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-outline pt-6 text-xs text-secondary-text sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} CampusX — Rent. Share. Earn. Connect.</p>
          <p>Verified Campus Network • Timezone Display: Asia/Kolkata</p>
        </div>
      </PageContainer>
    </footer>
  );
}

