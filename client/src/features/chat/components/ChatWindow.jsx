import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCheck,
  ExternalLink,
  Flag,
  Send,
  Wifi,
  WifiOff,
  User as UserIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { useSocket } from '../../../hooks/useSocket.js';
import { formatISTTimestamp } from '../../../utils/formatters.js';
import {
  useConversationDetailQuery,
  useConversationMessagesQuery,
  useMarkConversationReadMutation,
  useSendMessageMutation,
} from '../chatHooks.js';
import { ReportModal } from '../../reports/components/ReportModal.jsx';

export function ChatWindow({ conversationId, onBack }) {
  const { user } = useAuth();
  const {
    socket,
    isConnected,
    connectionState,
    emitWithAck,
    joinConversation,
    leaveConversation,
    emitTypingStart,
    emitTypingStop,
  } = useSocket();

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);
  const typingTimerRef = useRef(null);
  const messagesEndRef = useRef(null);

  const detailQuery = useConversationDetailQuery(conversationId);
  const messagesQuery = useConversationMessagesQuery(conversationId, { page: 1, limit: 50 });
  const sendRestMutation = useSendMessageMutation(conversationId);
  const markReadMutation = useMarkConversationReadMutation();

  const conversation = detailQuery.data?.data?.conversation;
  const messages = messagesQuery.data?.data?.messages ?? [];

  // Join conversation Socket room & mark messages read
  useEffect(() => {
    if (!conversationId) return undefined;

    if (isConnected) {
      joinConversation(conversationId);
    }

    markReadMutation.mutate(conversationId);
    if (isConnected) {
      Promise.resolve(emitWithAck('message:read', { conversationId })).catch(() => {});
    }

    return () => {
      if (isConnected) {
        emitTypingStop(conversationId);
        leaveConversation(conversationId);
      }
      setPeerTyping(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, isConnected]);

  // Listen for peer typing events in this conversation
  useEffect(() => {
    if (!socket || !conversationId) return undefined;

    function handleTypingStart(payload) {
      if (payload?.conversationId !== conversationId) return;
      if (String(payload.userId) === String(user?.id)) return;
      setPeerTyping(true);
    }

    function handleTypingStop(payload) {
      if (payload?.conversationId !== conversationId) return;
      if (String(payload.userId) === String(user?.id)) return;
      setPeerTyping(false);
    }

    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);
    return () => {
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
    };
  }, [socket, conversationId, user?.id]);

  // Mark incoming messages read when actively viewing this conversation
  useEffect(() => {
    if (!conversationId || messages.length === 0) return;
    const latest = messages[messages.length - 1];
    if (latest && String(latest.senderId) !== String(user?.id) && !latest.readAt) {
      markReadMutation.mutate(conversationId);
      if (isConnected) {
        Promise.resolve(emitWithAck('message:read', { conversationId })).catch(() => {});
      }
    }
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, conversationId]);

  function handleDraftChange(e) {
    const val = e.target.value;
    setDraft(val);
    if (isConnected && conversationId) {
      emitTypingStart(conversationId);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        emitTypingStop(conversationId);
      }, 1500);
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    if (trimmed.length > 2000) {
      toast.error('Messages cannot exceed 2000 characters.');
      return;
    }

    const clientMessageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setSending(true);

    try {
      if (isConnected) {
        await emitWithAck('message:send', {
          conversationId,
          text: trimmed,
          clientMessageId,
        });
        emitTypingStop(conversationId);
      } else {
        await sendRestMutation.mutateAsync({ text: trimmed, clientMessageId });
      }
      setDraft('');
      messagesQuery.refetch();
      detailQuery.refetch();
    } catch (error) {
      // Fallback to REST if socket send failed transiently
      if (isConnected) {
        try {
          await sendRestMutation.mutateAsync({ text: trimmed, clientMessageId });
          setDraft('');
          messagesQuery.refetch();
        } catch (restError) {
          toast.error(restError?.message || 'Unable to send message.');
        }
      } else {
        toast.error(error?.message || 'Unable to send message.');
      }
    } finally {
      setSending(false);
    }
  }

  if (!conversationId) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-semibold text-neutral-700">Select a conversation</p>
        <p className="mt-1 text-xs text-neutral-500">
          Choose an active rental or service chat on the left to coordinate with your campus peer.
        </p>
      </div>
    );
  }

  const peer = conversation?.otherParticipant || conversation?.peer;
  const isRental = conversation?.contextType === 'BOOKING';
  const contextTitle =
    conversation?.contextTitle ||
    (isRental
      ? conversation?.booking?.itemTitle || conversation?.booking?.bookingNumber
      : conversation?.serviceOrder?.serviceTitle || conversation?.serviceOrder?.orderNumber);
  const contextHref =
    isRental && conversation?.bookingId
      ? `/dashboard/bookings/${conversation.bookingId}`
      : conversation?.contextType === 'SERVICE_ORDER' && conversation?.serviceOrderId
        ? `/dashboard/service-orders/${conversation.serviceOrderId}`
        : null;

  return (
    <div className="flex h-[clamp(420px,calc(100dvh-14.5rem),640px)] min-w-0 flex-col">
      {/* Header */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-outline bg-surface px-4 py-3 sm:px-5 sm:py-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to Inbox"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-outline text-secondary-text transition-colors hover:bg-background hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <h2 className="truncate text-sm font-bold text-on-surface">
              {peer?.fullName || 'Campus Peer'}
            </h2>
            {peer?.id && (
              <Link
                to={`/profile/${peer.id}`}
                className="inline-flex items-center gap-1 rounded-lg border border-outline bg-background px-2 py-0.5 text-[11px] font-medium text-on-surface hover:bg-surface-variant"
              >
                <UserIcon className="h-3 w-3" aria-hidden="true" />
                Profile
              </Link>
            )}
          </div>
          {contextTitle && (
            <div className="mt-0.5 flex items-center gap-2 text-xs text-secondary-text">
              <span className="truncate">{contextTitle}</span>
              {contextHref && (
                <Link
                  to={contextHref}
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  Open {isRental ? 'Booking' : 'Order'}
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span
            className={[
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold',
              isConnected
                ? 'bg-success-container text-on-success-container'
                : 'bg-warning-container text-on-warning-container',
            ].join(' ')}
          >
            {isConnected ? (
              <>
                <Wifi className="h-3 w-3" aria-hidden="true" /> Live
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" aria-hidden="true" />{' '}
                {connectionState === 'reconnecting' ? 'Reconnecting (REST active)' : 'REST mode'}
              </>
            )}
          </span>
          {peer?.id && (
            <button
              type="button"
              onClick={() =>
                setReportTarget({
                  targetType: 'USER',
                  targetId: peer.id,
                  targetLabel: peer.fullName,
                })
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-outline text-secondary-text transition-colors hover:bg-error-container hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              title="Report user"
              aria-label="Report user"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-background p-4">
        {messagesQuery.isLoading ? (
          <p className="py-8 text-center text-xs text-secondary-text">Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-xs text-secondary-text">
            No messages yet. Send a text message to coordinate pickup, return, or delivery details.
          </p>
        ) : (
          messages.map((msg) => {
            const isMine = String(msg.senderId) === String(user?.id);
            return (
              <div
                key={msg.id}
                className={['flex flex-col', isMine ? 'items-end' : 'items-start'].join(' ')}
              >
                <div className="group flex max-w-[82%] items-end gap-1.5">
                  {!isMine && (
                    <button
                      type="button"
                      onClick={() =>
                        setReportTarget({
                          targetType: 'MESSAGE',
                          targetId: msg.id,
                          targetLabel: 'Inappropriate chat message',
                        })
                      }
                      aria-label="Report message"
                      title="Report message"
                      className="mb-1 rounded p-1 text-outline-variant opacity-0 transition-opacity hover:bg-error-container hover:text-error focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary group-hover:opacity-100"
                    >
                      <Flag className="h-3 w-3" />
                    </button>
                  )}

                  <div
                    className={[
                      'rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
                      isMine
                        ? 'rounded-br-sm bg-primary text-on-primary'
                        : 'rounded-bl-sm border border-outline bg-surface text-on-surface',
                    ].join(' ')}
                  >
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  </div>
                </div>

                <div className="mt-1 flex items-center gap-1 text-[10px] tabular-nums text-secondary-text">
                  <span>{formatISTTimestamp(msg.createdAt)}</span>
                  {isMine && msg.readAt && (
                    <CheckCheck
                      className="h-3 w-3 text-primary"
                      aria-label="Read by recipient"
                    />
                  )}
                </div>
              </div>
            );
          })
        )}

        {peerTyping && (
          <p className="text-xs italic text-secondary-text">{peer?.fullName || 'Peer'} is typing...</p>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="flex items-end gap-2.5 border-t border-outline bg-surface px-4 py-3"
      >
        <div className="flex-1">
          <label htmlFor="chat-message-input" className="sr-only">
            Message text
          </label>
          <textarea
            id="chat-message-input"
            rows={2}
            value={draft}
            onChange={handleDraftChange}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend(e);
              }
            }}
            placeholder="Write a message (text-only, max 2000 characters)..."
            maxLength={2000}
            className="w-full resize-none rounded-lg border border-outline-variant bg-surface px-3.5 py-2 text-sm text-on-surface placeholder:text-secondary-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
        </div>
        <Button type="submit" size="sm" isLoading={sending} disabled={!draft.trim()}>
          <Send className="h-4 w-4" aria-hidden="true" />
          Send
        </Button>
      </form>

      <ReportModal
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType={reportTarget?.targetType || 'MESSAGE'}
        targetId={reportTarget?.targetId || ''}
        targetLabel={reportTarget?.targetLabel || ''}
      />
    </div>
  );
}
