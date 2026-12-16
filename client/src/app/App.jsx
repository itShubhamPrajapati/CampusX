import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { RouterProvider } from 'react-router-dom';
import { ErrorBoundary } from '../components/common/ErrorBoundary.jsx';
import GradualBlur from '../components/ui/GradualBlur.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { BackendReadinessProvider } from '../context/BackendReadinessContext.jsx';
import { SocketProvider } from '../context/SocketContext.jsx';
import { router } from './router.jsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error?.status >= 400 && error?.status < 500) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BackendReadinessProvider>
          <AuthProvider onSessionReset={() => queryClient.clear()}>
            <SocketProvider>
              <RouterProvider router={router} />
              <GradualBlur
                target="page"
                position="bottom"
                height="3.25rem"
                strength={1.35}
                layers={6}
                curve="bezier"
                exponential
                tint="rgba(245, 245, 245, 0.72)"
                autoHide
                zIndex={20}
              />
              <Toaster
                position="top-right"
                toastOptions={{
                  duration: 4000,
                  style: {
                    borderRadius: '10px',
                    border: '1px solid #303030',
                    background: '#111111',
                    color: '#ffffff',
                    fontSize: '13px',
                  },
                }}
              />
            </SocketProvider>
          </AuthProvider>
        </BackendReadinessProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
