import { Briefcase } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';

export function ServiceEmptyState({ hasFilters = false, onReset }) {
  return (
    <EmptyState
      icon={Briefcase}
      title={
        hasFilters
          ? 'No campus services match your filters'
          : 'No active student services listed in your college yet'
      }
      description={
        hasFilters
          ? 'Try clearing your search keyword or expanding your price/delivery filters.'
          : 'Be the first student on your campus to publish a creative or technical micro-service!'
      }
      action={
        hasFilters ? (
          <Button type="button" variant="outline" size="sm" onClick={onReset}>
            Clear All Filters
          </Button>
        ) : (
          <Button as={Link} to="/dashboard/services/new" variant="primary" size="sm">
            Offer a Campus Service
          </Button>
        )
      }
    />
  );
}
