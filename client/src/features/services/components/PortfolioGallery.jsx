import { Trash2 } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import { resolveMediaUrl } from '../../../utils/formatters.js';

export function PortfolioGallery({ portfolio = [], canDelete = false, onRemove, isRemovingId }) {
  if (!portfolio || portfolio.length === 0) {
    return (
      <p className="rounded-xl border border-outline bg-background p-4 text-xs text-secondary-text">
        No portfolio showcase items uploaded yet.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {portfolio.map((item) => (
        <div
          key={item.id}
          className="flex flex-col overflow-hidden rounded-xl border border-outline bg-surface shadow-card"
        >
          <div className="aspect-[16/10] bg-background">
            <img
              src={resolveMediaUrl(item.imageUrl)}
              alt={item.title}
              className="h-full w-full object-cover grayscale"
            />
          </div>
          <div className="flex flex-1 flex-col justify-between p-3.5">
            <div>
              <h4 className="text-sm font-bold text-on-surface">{item.title}</h4>
              {item.description && (
                <p className="mt-1 text-xs leading-relaxed text-secondary-text">{item.description}</p>
              )}
            </div>
            {canDelete && onRemove && (
              <div className="mt-3 border-t border-outline pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  isLoading={isRemovingId === item.id}
                  onClick={() => onRemove(item.id)}
                  className="text-on-surface hover:bg-secondary-container"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </Button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
