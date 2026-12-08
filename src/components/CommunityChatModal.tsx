import { ExternalLink, MessageSquare, Send, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getOrCreateAnonPlayerId } from '../game/systems/save';

export const DISCORD_INVITE_URL = 'https://discord.gg/CwxjycqEXP';

interface ChatMessage {
  id: number;
  playerId: string;
  displayName: string;
  message: string;
  createdAt: number;
}

interface CommunityChatModalProps {
  defaultName: string;
  onClose: () => void;
}

export function CommunityChatModal({
  defaultName,
  onClose,
}: CommunityChatModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const isRegistered =
    Boolean(defaultName) && defaultName !== 'Kathmandu Rider';
  const [name, setName] = useState(isRegistered ? defaultName : '');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(async () => {
    try {
      const res = await fetch('/api/chat');
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        messages?: ChatMessage[];
      };
      if (data?.ok && Array.isArray(data.messages)) {
        setMessages(data.messages);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMessages();
    const id = window.setInterval(() => {
      void loadMessages();
    }, 10_000);
    return () => window.clearInterval(id);
  }, [loadMessages]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: getOrCreateAnonPlayerId(),
          displayName: name.trim() || 'Kathmandu Rider',
          message: trimmed,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: ChatMessage;
        reason?: string;
      };
      if (!res.ok || !data?.ok || !data.message) {
        setError(data?.reason ?? 'Could not send message.');
        return;
      }
      setMessages((prev) => [...prev, data.message!]);
      setDraft('');
    } catch {
      setError('Network error — please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Community chat and feedback"
    >
      <div className="flex max-h-[88dvh] w-full max-w-[30rem] flex-col rounded-2xl border-2 border-[#5c4239] bg-[#24191b] p-4 text-[#f6ead4] shadow-[0_12px_28px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#47332e] pb-2.5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#f4be55]">
            <MessageSquare className="h-4 w-4" />
            <span>Community &amp; Feedback</span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 rounded-md bg-[#5865F2] px-2.5 py-1 text-[0.7rem] font-extrabold text-white hover:bg-[#6a75f5]"
            >
              <span>Join Discord</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close community chat"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#cbb79e] hover:bg-[#3a282a] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Message List */}
        <div
          ref={listRef}
          className="warm-scroll mt-3 min-h-[12rem] flex-1 space-y-2 overflow-y-auto rounded-xl border border-[#4a3632] bg-[#1a1214] p-3"
        >
          {loading ? (
            <div className="text-center text-xs text-[#b59e87]">
              Loading messages...
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center text-xs text-[#b59e87]">
              No messages yet! Share what you think or hop into Discord.
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className="rounded-lg border border-[#3a2a2c] bg-[#261b1d] px-3 py-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[0.7rem] font-extrabold text-[#f4be55]">
                    {m.displayName}
                  </span>
                  <span className="font-mono-num text-[0.65rem] text-[#9e8975]">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-0.5 text-xs leading-snug break-words text-[#efe2cc]">
                  {m.message}
                </p>
              </div>
            ))
          )}
        </div>

        {error && (
          <div className="mt-2 text-[0.7rem] font-semibold text-[#e8746b]">
            {error}
          </div>
        )}

        {/* Composer */}
        <form onSubmit={(e) => void handleSend(e)} className="mt-3 space-y-2">
          <div className="flex items-center gap-2">
            {isRegistered ? (
              <div
                aria-label="Locked display name"
                className="rounded-lg border border-[#5c4239] bg-[#2a1d1f] px-2.5 py-1.5 text-xs font-bold text-[#f4be55]"
              >
                {name}
              </div>
            ) : (
              <input
                type="text"
                value={name}
                maxLength={24}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                aria-label="Display name"
                className="w-36 rounded-lg border border-[#5c4239] bg-[#1a1214] px-2.5 py-1.5 text-xs text-[#f6ead4] placeholder-[#8d7969] focus:border-[#f4be55] focus:outline-none"
              />
            )}
            <input
              type="text"
              value={draft}
              maxLength={240}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Drop feedback, ideas, or say hi..."
              aria-label="Chat message"
              className="flex-1 rounded-lg border border-[#5c4239] bg-[#1a1214] px-2.5 py-1.5 text-xs text-[#f6ead4] placeholder-[#8d7969] focus:border-[#f4be55] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Send message"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#f4be55] text-[#231618] hover:bg-[#ffcf6e] disabled:cursor-not-allowed disabled:bg-[#3d2d2a] disabled:text-[#8d7969]"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
