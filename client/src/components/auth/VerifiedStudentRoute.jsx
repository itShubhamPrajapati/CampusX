import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { Spinner } from '../ui/Spinner.jsx';

export function VerifiedStudentRoute({ children }) {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <Spinner fullHeight label="Verifying student session..." />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') {
    return <Navigate to="/admin" replace />;
  }

  if (user.accountStatus === 'SUSPENDED') {
    return <Navigate to="/verification-pending" replace />;
  }

  if (!user.isEmailVerified) {
    return <Navigate to="/verify-email" replace state={{ email: user.email }} />;
  }

  if (user.verificationStatus !== 'VERIFIED') {
    return <Navigate to="/verification-pending" replace />;
  }

  return children || <Outlet />;
}
