import { Search, X } from 'lucide-react';
import { Input } from '../../../components/ui/Input.jsx';

export function ServiceSearchBar({ value, onChange, onClear }) {
  return (
    <div className="relative w-full min-w-0 flex-1">
      <Input
        icon={Search}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search skills, editing, tutoring..."
        aria-label="Search student services"
        className="min-h-[44px] min-w-0 pr-10"
      />
      {value && (
        <button
          type="button"
          onClick={onClear}
          className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-secondary-text transition-colors hover:bg-surface-container-low hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Clear search"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
