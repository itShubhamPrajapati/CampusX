import { useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, ArrowRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  useUnreadNotificationsCountQuery,
} from './notificationHooks.js';
import { resolveNotificationHref } from './notificationUtils.js';
import { formatISTTimestamp } from '../../utils/formatters.js';

export function NotificationBell({ popoverClassName = 'right-0' } = {}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const navigate = useNavigate();

  const unreadQuery = useUnreadNotificationsCountQuery();
  const listQuery = useNotificationsQuery({ page: 1, limit: 6 }, { enabled: open });
  const markReadMutation = useMarkNotificationReadMutation();
  const markAllMutation = useMarkAllNotificationsReadMutation();

  const unreadCount = unreadQuery.data?.data?.unreadCount ?? 0;
  const recentItems = listQuery.data?.data?.notifications ?? [];

  useEffect(() => {
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function handleItemClick(notif) {
    if (!notif.isRead) {
      try {
        await markReadMutation.mutateAsync(notif.id);
      } catch {
        // non-fatal; still navigate
      }
    }
    setOpen(false);
    navigate(resolveNotificationHref(notif));
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open notifications"
        aria-expanded={open}
        aria-haspopup="true"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-outline bg-surface text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-on-primary">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`cx-glass absolute z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-surface/95 shadow-elevated sm:w-96 ${popoverClassName}`}
        >
          <div className="flex items-center justify-between border-b border-outline px-4 py-3">
            <div>
              <p className="text-sm font-bold text-on-surface">Notifications</p>
              <p className="text-[11px] tabular-nums text-secondary-text">
                {unreadCount} unread update{unreadCount === 1 ? '' : 's'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                disabled={markAllMutation.isPending}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-secondary-container disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-outline overflow-y-auto">
            {listQuery.isLoading ? (
              <p className="px-4 py-6 text-center text-xs text-secondary-text">Loading updates...</p>
            ) : recentItems.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-secondary-text">
                You are all caught up — no notifications yet.
              </p>
            ) : (
              recentItems.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => handleItemClick(notif)}
                  className={[
                    'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-background',
                    notif.isRead ? 'bg-surface' : 'bg-primary-container',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                      notif.isRead ? 'bg-outline-variant' : 'bg-primary',
                    ].join(' ')}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-on-surface">{notif.title}</p>
                      {notif.isRead && (
                        <Check className="h-3 w-3 shrink-0 text-secondary-text" aria-hidden="true" />
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-neutral-600">{notif.message}</p>
                    <p className="mt-1 text-[10px] text-neutral-400">
                      {formatISTTimestamp(notif.createdAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-neutral-100 bg-neutral-50 px-4 py-2.5">
            <Link
              to="/dashboard/notifications"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-800"
            >
              View all notifications
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
