import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getPostAuthRoute } from '../../features/auth/authUtils.js';
import { useAuth } from '../../hooks/useAuth.js';
import { Spinner } from '../ui/Spinner.jsx';

export function AdminRoute({ children }) {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <Spinner fullHeight label="Checking administrator session..." />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
    return <Navigate to={getPostAuthRoute(user)} replace />;
  }

  return children || <Outlet />;
}
