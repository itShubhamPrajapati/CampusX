import { useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ChatWindow } from '../features/chat/components/ChatWindow.jsx';
import { ConversationList } from '../features/chat/components/ConversationList.jsx';
import { useConversationsQuery } from '../features/chat/chatHooks.js';

export function MessagesPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();

  const listQuery = useConversationsQuery({ page: 1, limit: 30 });
  const conversations = useMemo(
    () => listQuery.data?.data?.conversations ?? [],
    [listQuery.data?.data?.conversations]
  );

  useEffect(() => {
    if (!conversationId && conversations.length > 0) {
      navigate(`/dashboard/messages/${conversations[0].id}`, { replace: true });
    }
  }, [conversationId, conversations, navigate]);

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface p-5 sm:p-6">
        <h1 className="font-display text-2xl font-extrabold text-on-surface">Messages</h1>
        <p className="mt-1 text-sm text-secondary-text">
          Direct text messaging strictly between verified participants of an active booking or
          service order.
        </p>
      </div>

      {listQuery.isError ? (
        <ErrorState
          title="Could Not Load Conversations"
          message={listQuery.error?.message}
          onRetry={() => listQuery.refetch()}
        />
      ) : (
        <div className="cx-surface grid min-w-0 overflow-hidden lg:grid-cols-[320px_1fr]">
          <div
            className={[
              'min-w-0 border-b border-outline lg:block lg:border-b-0 lg:border-r',
              conversationId ? 'hidden' : 'block',
            ].join(' ')}
          >
            <div className="border-b border-outline px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-secondary-text">
                Inbox ({conversations.length})
              </p>
            </div>
            <div className="max-h-[clamp(360px,calc(100dvh-16rem),560px)] overflow-y-auto">
              <ConversationList
                conversations={conversations}
                selectedId={conversationId || ''}
                onSelect={(id) => navigate(`/dashboard/messages/${id}`)}
                isLoading={listQuery.isLoading}
              />
            </div>
          </div>

          <div className={['min-w-0', conversationId ? 'block' : 'hidden lg:block'].join(' ')}>
            <ChatWindow
              conversationId={conversationId || ''}
              onBack={() => navigate('/dashboard/messages')}
            />
          </div>
        </div>
      )}
    </div>
  );
}
