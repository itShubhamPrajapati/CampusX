import { useQuery } from '@tanstack/react-query';
import { fetchApiHealth, fetchApiReadiness } from '../services/healthService.js';

export function useApiHealth() {
  return useQuery({
    queryKey: ['api-health'],
    queryFn: fetchApiHealth,
    retry: 1,
    refetchInterval: 30000,
  });
}

export function useApiReadiness() {
  return useQuery({
    queryKey: ['api-readiness'],
    queryFn: fetchApiReadiness,
    retry: false,
    refetchInterval: 30000,
  });
}

