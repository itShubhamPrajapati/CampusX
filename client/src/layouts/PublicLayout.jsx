import { Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '../components/common/ErrorBoundary.jsx';
import { Footer } from '../components/layout/Footer.jsx';
import { Navbar } from '../components/layout/Navbar.jsx';

export function PublicLayout() {
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-screen w-full min-w-0 flex-col bg-background">
      <Navbar />
      <main className="min-w-0 flex-1">
        <ErrorBoundary inline resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}

