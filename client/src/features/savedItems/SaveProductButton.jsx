import { Heart } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { useSavedItemIdsQuery, useToggleSavedItemMutation } from './savedItemsHooks.js';

export function SaveProductButton({ itemId, title = 'product', size = 'icon', className = '' }) {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const idsQuery = useSavedItemIdsQuery();
  const toggleMutation = useToggleSavedItemMutation();

  const savedIds = idsQuery.data?.data?.itemIds || [];
  const isSaved = savedIds.includes(String(itemId));

  async function handleClick(event) {
    event.preventDefault();
    event.stopPropagation();

    if (!isAuthenticated) {
      toast('Sign in to save items to your wishlist.');
      navigate('/login');
      return;
    }

    if (user?.role !== 'STUDENT' || user?.verificationStatus !== 'VERIFIED') {
      toast.error('Verified student account required to save items.');
      return;
    }

    if (toggleMutation.isPending) return;

    try {
      await toggleMutation.mutateAsync({ itemId, isSaved });
      toast.success(isSaved ? 'Removed from Saved Items.' : 'Saved to your wishlist.');
    } catch (err) {
      toast.error(err?.message || 'Unable to update saved items.');
    }
  }

  if (size === 'button') {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={isSaved}
        aria-label={isSaved ? `Remove ${title} from saved items` : `Save ${title}`}
        disabled={toggleMutation.isPending}
        className={[
          'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50',
          isSaved
            ? 'border-primary bg-primary text-on-primary'
            : 'border-outline bg-surface text-on-surface hover:border-primary/50',
          className,
        ].join(' ')}
      >
        <Heart
          className={['h-3.5 w-3.5 shrink-0', isSaved ? 'fill-current' : ''].join(' ')}
          aria-hidden="true"
        />
        {isSaved ? 'Saved' : 'Save'}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={isSaved}
      aria-label={isSaved ? `Remove ${title} from saved items` : `Save ${title}`}
      disabled={toggleMutation.isPending}
      className={[
        'inline-flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50',
        isSaved
          ? 'border-primary bg-primary text-on-primary shadow-sm'
          : 'border-outline bg-surface/90 text-on-surface hover:border-primary/60',
        className,
      ].join(' ')}
    >
      <Heart
        className={['h-3.5 w-3.5', isSaved ? 'fill-current' : ''].join(' ')}
        aria-hidden="true"
      />
    </button>
  );
}
