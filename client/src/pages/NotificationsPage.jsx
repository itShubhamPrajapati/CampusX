import { useState } from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import {
  useDeleteNotificationMutation,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from '../features/notifications/notificationHooks.js';
import { resolveNotificationHref } from '../features/notifications/notificationUtils.js';
import { formatISTTimestamp } from '../utils/formatters.js';

function getISTDateKey(dateValue) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return 'earlier';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function groupNotificationsByDate(list) {
  const now = new Date();
  const todayKey = getISTDateKey(now);
  const yesterdayKey = getISTDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000));

  const buckets = {
    Today: [],
    Yesterday: [],
    Earlier: [],
  };

  for (const notif of list) {
    const key = getISTDateKey(notif.createdAt);
    if (key === todayKey) {
      buckets.Today.push(notif);
    } else if (key === yesterdayKey) {
      buckets.Yesterday.push(notif);
    } else {
      buckets.Earlier.push(notif);
    }
  }

  return ['Today', 'Yesterday', 'Earlier']
    .filter((label) => buckets[label].length > 0)
    .map((label) => ({ label, items: buckets[label] }));
}

export function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);

  const query = useNotificationsQuery({ unreadOnly: unreadOnly ? 'true' : 'false', page, limit: 20 });
  const markReadMutation = useMarkNotificationReadMutation();
  const markAllMutation = useMarkAllNotificationsReadMutation();
  const deleteMutation = useDeleteNotificationMutation();

  const notifications = query.data?.data?.notifications ?? [];
  const unreadCount = query.data?.data?.unreadCount ?? 0;
  const pagination = query.data?.data?.pagination ?? { page: 1, totalPages: 1 };

  async function handleMarkAll() {
    try {
      await markAllMutation.mutateAsync();
      toast.success('All notifications marked as read.');
    } catch (error) {
      toast.error(error?.message || 'Unable to update notifications.');
    }
  }

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold text-on-surface">Notifications</h1>
          <p className="mt-1 text-sm text-secondary-text">
            Real-time and persistent updates for rentals, payments, QR handovers, messages, and
            reviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={unreadOnly ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              setUnreadOnly((prev) => !prev);
              setPage(1);
            }}
          >
            {unreadOnly ? 'Showing Unread Only' : `Unread (${unreadCount})`}
          </Button>
          {unreadCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              isLoading={markAllMutation.isPending}
              onClick={handleMarkAll}
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark All Read
            </Button>
          )}
        </div>
      </div>

      {query.isLoading ? (
        <Spinner fullHeight label="Loading notifications..." />
      ) : query.isError ? (
        <ErrorState
          title="Could Not Load Notifications"
          message={query.error?.message}
          onRetry={() => query.refetch()}
        />
      ) : notifications.length === 0 ? (
        <div className="cx-surface border-dashed p-12 text-center">
          <Bell className="mx-auto h-10 w-10 text-outline-variant" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-on-surface">
            {unreadOnly ? 'No unread notifications' : 'No notifications yet'}
          </p>
          <p className="mt-1 text-xs text-secondary-text">
            Activity across your rentals, services, and messages will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupNotificationsByDate(notifications).map((group) => (
            <section key={group.label} className="cx-surface overflow-hidden" aria-label={`${group.label} notifications`}>
              <div className="border-b border-outline bg-background px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                {group.label}
              </div>
              <div className="divide-y divide-outline">
                {group.items.map((notif) => (
                  <div
                    key={notif.id}
                    className={[
                      'flex flex-wrap items-start justify-between gap-4 px-5 py-4 transition-colors',
                      notif.isRead ? 'bg-surface' : 'bg-primary-container',
                    ].join(' ')}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={notif.isRead ? 'neutral' : 'info'}>{notif.type}</Badge>
                        {!notif.isRead && (
                          <span className="text-[11px] font-bold uppercase text-primary">New</span>
                        )}
                        <span className="text-xs tabular-nums text-secondary-text">
                          {formatISTTimestamp(notif.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-on-surface">{notif.title}</p>
                      <p className="text-sm text-secondary-text">{notif.message}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        as={Link}
                        to={resolveNotificationHref(notif)}
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (!notif.isRead) markReadMutation.mutate(notif.id);
                        }}
                      >
                        Open
                      </Button>
                      {!notif.isRead && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => markReadMutation.mutate(notif.id)}
                        >
                          Mark read
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(notif.id)}
                        aria-label="Delete notification"
                        className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-50 hover:text-neutral-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className="text-xs font-medium text-neutral-600">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
