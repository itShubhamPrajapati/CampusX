import { Package, PlusCircle, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';

export function RentalEmptyState({ hasFilters, onClearFilters }) {
  return (
    <EmptyState
      icon={Package}
      title={hasFilters ? 'No matching rental items found' : 'No active listings in your college yet'}
      description={
        hasFilters
          ? 'Try broadening your search keywords, changing the category, or resetting price filters.'
          : 'Be the first verified student in your college to list academic gear, lab equipment, or electronics.'
      }
      action={
        <div className="flex flex-wrap justify-center gap-3">
          {hasFilters && (
            <Button type="button" variant="outline" size="sm" onClick={onClearFilters}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Clear Filters
            </Button>
          )}
          <Button as={Link} to="/dashboard/listings/new" variant="primary" size="sm">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Add Rental Item
          </Button>
        </div>
      }
    />
  );
}
