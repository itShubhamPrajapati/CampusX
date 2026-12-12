import { Activity } from 'lucide-react';
import toast from 'react-hot-toast';
import { useApiHealth } from '../../hooks/useApiHealth.js';

export function ApiHealthBadge() {
  const { data, isLoading, isError, refetch, isFetching } = useApiHealth();

  const dbState = data?.data?.database?.state;
  const isDbReady = Boolean(data?.data?.database?.isReady);

  let dotClass = 'bg-outline-variant';
  let pillClass = 'border-outline bg-background text-on-surface hover:bg-secondary-container';
  let label = 'Checking API...';

  if (isLoading) {
    label = 'Checking API...';
  } else if (isError) {
    dotClass = 'bg-primary';
    pillClass = 'border-primary/40 bg-secondary-container text-on-surface hover:bg-outline';
    label = 'API Offline';
  } else if (isDbReady) {
    dotClass = 'bg-primary';
    pillClass = 'border-outline bg-surface text-on-surface hover:bg-background';
    label = 'API & DB Ready';
  } else {
    dotClass = 'bg-outline-variant';
    pillClass = 'border-outline-variant bg-secondary-container text-on-surface hover:bg-outline';
    label = `API Online (DB: ${dbState || 'unavailable'})`;
  }

  async function handleRefresh() {
    const result = await refetch();
    if (result.isError) {
      toast.error('Backend API unreachable at configured base URL.');
    } else {
      const state = result.data?.data?.database?.state || 'unknown';
      toast.success(`API reachable • Database status: ${state}`);
    }
  }

  return (
    <button
      type="button"
      onClick={handleRefresh}
      disabled={isFetching}
      title="Click to re-check backend /api/v1/health"
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition-colors duration-state-change ${pillClass}`}
    >
      <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
