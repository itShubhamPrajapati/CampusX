import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Button } from '../components/ui/Button.jsx';

export function NotFound() {
  return (
    <PageContainer className="py-20">
      <div className="cx-surface cx-enter mx-auto max-w-md p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-outline bg-background text-on-surface">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-secondary-text">
          Error 404
        </p>
        <h1 className="mt-1 font-headline text-2xl font-extrabold text-on-surface">
          Page Not Found
        </h1>
        <p className="mt-2 text-sm text-secondary-text">
          The CampusX page you requested does not exist or may have moved.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button as={Link} to="/" variant="primary" size="sm">
            Return Home
          </Button>
          <Button as={Link} to="/buy" variant="outline" size="sm">
            Buy Products
          </Button>
          <Button as={Link} to="/rentals" variant="ghost" size="sm">
            Browse Rentals
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}
