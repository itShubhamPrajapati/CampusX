import { Search, X } from 'lucide-react';
import { Input } from '../../../components/ui/Input.jsx';

export function RentalSearchBar({ value, onChange, onClear }) {
  return (
    <div className="relative flex-1">
      <Input
        icon={Search}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search equipment by title, brand, or description..."
        aria-label="Search rental items"
        className="pr-10"
      />
      {value && (
        <button
          type="button"
          onClick={onClear}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600"
          aria-label="Clear search"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
