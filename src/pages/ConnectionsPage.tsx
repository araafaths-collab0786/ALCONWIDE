import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { AuthUser, ChatMessage, ConversationItem } from '../types.ts';
import { Avatar } from '../components/Avatar.tsx';

interface ConnectionsPageProps {
  user: AuthUser;
  initialConversationId?: number | null;
  onClearInitialConversation: () => void;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ConnectionsPage({
  user,
  initialConversationId,
  onClearInitialConversation,
}: ConnectionsPageProps) {
  const { socket, setUnreadMessages } = useAuth();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(initialConversationId ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async () => {
    try {
      const data = await apiRequest<{ conversations: ConversationItem[] }>('/api/conversations');
      setConversations(data.conversations);
      const totalUnread = data.conversations.reduce((acc, c) => acc + c.unreadCount, 0);
      setUnreadMessages(totalUnread);
      if (!selectedId && data.conversations.length > 0) {
        setSelectedId(initialConversationId ?? data.conversations[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load connections.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (initialConversationId) {
      setSelectedId(initialConversationId);
      onClearInitialConversation();
    }
  }, [initialConversationId, onClearInitialConversation]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    setError('');
    apiRequest<{ messages: ChatMessage[] }>(`/api/conversations/${selectedId}/messages`)
      .then((res) => {
        setMessages(res.messages);
        setConversations((prev) => {
          const next = prev.map((c) => (c.id === selectedId ? { ...c, unreadCount: 0 } : c));
          setUnreadMessages(next.reduce((acc, c) => acc + c.unreadCount, 0));
          return next;
        });
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load messages.');
      })
      .finally(() => setLoadingMsgs(false));

    if (socket) {
      socket.emit('conversation:join', selectedId);
      return () => {
        socket.emit('conversation:leave', selectedId);
      };
    }
  }, [selectedId, socket]);

  useEffect(() => {
    if (!socket) return;
    const handleIncoming = (msg: ChatMessage) => {
      if (msg.conversationId === selectedId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      }
      loadConversations();
    };
    socket.on('message:new', handleIncoming);
    return () => {
      socket.off('message:new', handleIncoming);
    };
  }, [socket, selectedId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim() || sending) return;
    const text = draft.trim();
    setSending(true);
    setError('');
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/conversations/${selectedId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body: text }),
        },
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message],
      );
      setDraft('');
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const activeConversation = conversations.find((c) => c.id === selectedId) ?? null;

  return (
    <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12">
      <div>
        <p className="text-sm font-medium text-[#0F3D3A]">Private Messaging</p>
        <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-bold text-[#6C151E]">
          My Connections
        </h1>
        <p className="mt-1.5 text-sm text-[#4E332D]">
          Every conversation is strictly private between the connected student and alumnus.
        </p>
      </div>

      {error && (
        <p className="mt-4 text-sm text-[#6C151E] bg-[#6C151E]/10 px-4 py-2.5 rounded-lg">
          {error}
        </p>
      )}

      <div className="mt-8 bg-[#FBF3EA] border border-[#D8B693] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[540px]">
        {/* Left Conversation List */}
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#DFC09F] bg-[#FAF0E4] flex flex-col">
          <div className="px-5 py-4 border-b border-[#DFC09F]">
            <h2 className="font-serif text-lg font-semibold text-[#0F3D3A]">
              Conversations ({conversations.length})
            </h2>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E6CAAE]">
            {loadingList ? (
              <p className="p-6 text-sm text-[#5C403B]">Loading connections...</p>
            ) : conversations.length === 0 ? (
              <div className="p-6 text-sm text-[#5C403B] leading-relaxed">
                {user.role === 'student'
                  ? 'No conversations yet. Explore alumni and select Connect or Send Private Message to begin.'
                  : 'No student messages yet. When a student connects or confirms an appointment, your private thread will appear here.'}
              </div>
            ) : (
              conversations.map((conv) => {
                const isActive = conv.id === selectedId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className={`w-full text-left px-5 py-4 flex items-start gap-3 transition-colors cursor-pointer ${
                      isActive ? 'bg-[#0F3D3A] text-[#F5DABF]' : 'hover:bg-[#F3DFC8]'
                    }`}
                  >
                    <Avatar
                      name={conv.counterpartName}
                      src={conv.counterpartAvatar}
                      size="sm"
                      tone={isActive ? 'bordeaux' : 'green'}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-sm font-semibold truncate ${
                            isActive ? 'text-white' : 'text-[#2B1714]'
                          }`}
                        >
                          {conv.counterpartName}
                        </span>
                        {conv.unreadCount > 0 && (
                          <span
                            className={`text-xs font-bold tabular-nums shrink-0 ${
                              isActive ? 'text-[#F5DABF]' : 'text-[#6C151E]'
                            }`}
                          >
                            {conv.unreadCount} new
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs truncate mt-0.5 ${
                          isActive ? 'text-[#F5DABF]/80' : 'text-[#5C403B]'
                        }`}
                      >
                        {conv.lastMessage ? conv.lastMessage.body : 'Start the conversation'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Chat Thread */}
        <div className="md:col-span-8 flex flex-col bg-[#FBF3EA]">
          {activeConversation ? (
            <>
              <div className="px-6 py-4 border-b border-[#DFC09F] flex items-center gap-3">
                <Avatar
                  name={activeConversation.counterpartName}
                  src={activeConversation.counterpartAvatar}
                  size="sm"
                />
                <div className="min-w-0">
                  <h3 className="font-serif text-lg font-semibold text-[#2B1714] truncate">
                    {activeConversation.counterpartName}
                  </h3>
                  <p className="text-xs text-[#5C403B] truncate">
                    {activeConversation.counterpartDepartment} · Private mentorship thread
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 max-h-[400px]">
                {loadingMsgs ? (
                  <p className="text-sm text-[#5C403B] text-center py-8">Loading messages...</p>
                ) : messages.length === 0 ? (
                  <p className="text-sm text-[#5C403B] text-center py-8">
                    Send your first message to {activeConversation.counterpartName}.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderUserId === user.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            isMine
                              ? 'bg-[#0F3D3A] text-[#F5DABF]'
                              : 'bg-[#EFE0CE] text-[#2B1714]'
                          }`}
                        >
                          {msg.body}
                        </div>
                        <span className="mt-1 text-[11px] text-[#705049] tabular-nums">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="p-4 border-t border-[#DFC09F] bg-[#FAF0E4] flex items-center gap-3"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a private message..."
                  className="flex-1 rounded-lg border border-[#CFA985] bg-white/90 px-4 py-2.5 text-sm text-[#2B1714]"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#6C151E] text-[#F5DABF] text-sm font-medium hover:bg-[#520F16] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Send className="h-4 w-4" />
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <p className="text-sm text-[#5C403B]">
                Select a conversation on the left to view your private messages.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
