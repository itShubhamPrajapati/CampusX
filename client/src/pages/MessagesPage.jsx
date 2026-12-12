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
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-neutral-900">Messages</h1>
        <p className="mt-1 text-sm text-neutral-600">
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
        <div className="grid overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm lg:grid-cols-[320px_1fr]">
          <div
            className={[
              'border-b border-neutral-200 lg:block lg:border-b-0 lg:border-r',
              conversationId ? 'hidden' : 'block',
            ].join(' ')}
          >
            <div className="border-b border-neutral-100 px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Inbox ({conversations.length})
              </p>
            </div>
            <div className="max-h-[520px] overflow-y-auto">
              <ConversationList
                conversations={conversations}
                selectedId={conversationId || ''}
                onSelect={(id) => navigate(`/dashboard/messages/${id}`)}
                isLoading={listQuery.isLoading}
              />
            </div>
          </div>

          <div className={[conversationId ? 'block' : 'hidden lg:block'].join(' ')}>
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
