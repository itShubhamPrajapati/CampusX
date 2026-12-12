import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';

export function RentalPagination({ meta, onPageChange }) {
  if (!meta || meta.totalPages <= 1) return null;

  return (
    <div className="mt-8 flex flex-col items-center justify-between gap-3 rounded-xl border border-outline bg-surface px-4 py-3 shadow-card sm:flex-row">
      <p className="text-xs font-medium tabular-nums text-secondary-text">
        Page <span className="font-bold text-on-surface">{meta.page}</span> of{' '}
        <span className="font-bold text-on-surface">{meta.totalPages}</span> ({meta.total}{' '}
        {meta.total === 1 ? 'listing' : 'listings'})
      </p>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!meta.hasPreviousPage}
          onClick={() => onPageChange(meta.page - 1)}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!meta.hasNextPage}
          onClick={() => onPageChange(meta.page + 1)}
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
