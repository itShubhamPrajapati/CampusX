import { MessageSquare, Package, Briefcase } from 'lucide-react';
import { formatISTTimestamp } from '../../../utils/formatters.js';

export function ConversationList({
  conversations = [],
  selectedId = '',
  onSelect,
  isLoading = false,
}) {
  if (isLoading) {
    return (
      <div className="space-y-2 p-3">
        {[1, 2, 3].map((n) => (
          <div key={n} className="h-16 animate-pulse rounded-xl bg-neutral-100" />
        ))}
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
        <MessageSquare className="h-8 w-8 text-neutral-300" aria-hidden="true" />
        <p className="mt-3 text-sm font-semibold text-neutral-800">No conversations yet</p>
        <p className="mt-1 text-xs text-neutral-500">
          Open any booking or service order and click Message to start a chat with your peer.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-outline">
      {conversations.map((conv) => {
        const active = conv.id === selectedId;
        const peer = conv.otherParticipant || conv.peer;
        const isRental = conv.contextType === 'BOOKING';
        const contextTitle =
          conv.contextTitle ||
          (isRental
            ? conv.booking?.itemTitle || conv.booking?.bookingNumber
            : conv.serviceOrder?.serviceTitle || conv.serviceOrder?.orderNumber) ||
          conv.contextType;

        return (
          <button
            key={conv.id}
            type="button"
            onClick={() => onSelect(conv.id)}
            className={[
              'flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors',
              active ? 'bg-primary-container/70' : 'hover:bg-background',
            ].join(' ')}
          >
            <span
              className={[
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                active ? 'bg-primary text-on-primary' : 'bg-surface-variant text-on-surface',
              ].join(' ')}
            >
              {(peer?.fullName || 'CX').slice(0, 2).toUpperCase()}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-on-surface">
                  {peer?.fullName || 'Campus Peer'}
                </p>
                {conv.unreadCount > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold tabular-nums text-on-primary">
                    {conv.unreadCount}
                  </span>
                )}
              </div>

              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-primary">
                {isRental ? (
                  <Package className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Briefcase className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{contextTitle}</span>
              </div>

              <p className="mt-1 truncate text-xs text-neutral-500">
                {conv.lastMessage || 'Conversation started — say hello!'}
              </p>

              {conv.lastMessageAt && (
                <p className="mt-0.5 text-[10px] text-neutral-400">
                  {formatISTTimestamp(conv.lastMessageAt)}
                </p>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
