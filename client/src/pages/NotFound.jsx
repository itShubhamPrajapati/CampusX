import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Button } from '../components/ui/Button.jsx';

export function NotFound() {
  return (
    <PageContainer className="py-20">
      <div className="mx-auto max-w-md rounded-xl border border-outline bg-surface p-8 text-center shadow-card">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-primary">Error 404</p>
        <h1 className="mt-1 font-headline text-2xl font-bold text-on-surface">Page Not Found</h1>
        <p className="mt-2 text-sm text-secondary-text">
          The CampusX page you requested does not exist or may have moved.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button as={Link} to="/" variant="primary" size="sm">
            Return Home
          </Button>
          <Button as={Link} to="/rentals" variant="outline" size="sm">
            Browse Rentals
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}
