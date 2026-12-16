import { useQuery } from '@tanstack/react-query';
import { fetchApiHealth, fetchApiReadiness } from '../services/healthService.js';
import { useBackendReadiness } from './useBackendReadiness.js';

export function useApiHealth() {
  const readiness = useBackendReadiness();

  const fallbackQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchApiHealth,
    enabled: !readiness.hasProvider,
    staleTime: 90_000,
    retry: 1,
    refetchInterval: 90_000,
    refetchIntervalInBackground: false,
  });

  if (readiness.hasProvider) {
    const dbPayload = readiness.payload?.data?.database ??
      readiness.payload?.errors?.database ?? {
        configured: true,
        state: readiness.isReady ? 'connected' : readiness.isWaking ? 'connecting' : 'disconnected',
        isReady: readiness.isReady,
      };

    return {
      data: {
        success: readiness.isReady,
        data: {
          application: 'CampusX',
          status: readiness.isReady ? 'ok' : readiness.status,
          database: dbPayload,
        },
      },
      isLoading: readiness.isChecking,
      isError: readiness.isUnavailable,
      isFetching: readiness.isChecking || readiness.isWaking,
      refetch: async () => {
        const res = await readiness.retryReadiness();
        return {
          isError: !res?.ready,
          data: {
            data: {
              database:
                res?.payload?.data?.database ??
                res?.payload?.errors?.database ?? {
                  state: res?.ready ? 'connected' : 'disconnected',
                  isReady: Boolean(res?.ready),
                },
            },
          },
        };
      },
    };
  }

  return fallbackQuery;
}

export function useApiReadiness() {
  const readiness = useBackendReadiness();

  const fallbackQuery = useQuery({
    queryKey: ['api-readiness'],
    queryFn: fetchApiReadiness,
    enabled: !readiness.hasProvider,
    staleTime: 90_000,
    retry: false,
    refetchInterval: 90_000,
    refetchIntervalInBackground: false,
  });

  if (readiness.hasProvider) {
    return {
      data: {
        ready: readiness.isReady,
        statusCode: readiness.statusCode ?? (readiness.isReady ? 200 : 503),
        payload: readiness.payload,
      },
      isLoading: readiness.isChecking,
      isError: readiness.isUnavailable,
      isFetching: readiness.isChecking || readiness.isWaking,
      refetch: readiness.retryReadiness,
    };
  }

  return fallbackQuery;
}
