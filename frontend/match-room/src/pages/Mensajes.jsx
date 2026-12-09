import {
  ArrowLeft,
  Ban,
  CheckCheck,
  Clock3,
  MessageCircle,
  Search,
  Send,
  WifiOff,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ProfileAvatar from "../components/ProfileAvatar";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { useAuth } from "../hooks/useAuth";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { chatService } from "../services/chatService";
import { safetyService } from "../services/safetyService";
import {
  connectChatSocket,
  joinConversation,
  subscribeChatEvents,
} from "../services/chatSocket";
import { mergeMessage, mergeMessages } from "../utils/chatMessages";
import {
  readPrivateSnapshot,
  savePrivateSnapshot,
} from "../services/offlineAccessService";

function displayName(user) {
  return (
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    "Usuario de Match Room"
  );
}
function time(value) {
  return value
    ? new Date(value).toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
}
function newClientId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(16).slice(2)}`
  );
}

export default function Mensajes() {
  const { id: conversationId } = useParams();
  const { user, status } = useAuth();
  const userId = user?.id;
  const online = useOnlineStatus();
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selected, setSelected] = useState(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [messageLoading, setMessageLoading] = useState(false);
  const [error, setError] = useState("");
  const [blocking, setBlocking] = useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const listRef = useRef(null);
  const acknowledgedMessages = useRef(new Set());
  const stickToBottom = useRef(true);
  const flushingPending = useRef(false);

  const saveSnapshot = useCallback(
    (key, value) => {
      if (userId) void savePrivateSnapshot(userId, key, value).catch(() => {});
    },
    [userId],
  );

  const handleMessageScroll = () => {
    const list = listRef.current;
    if (!list) return;
    stickToBottom.current =
      list.scrollHeight - list.scrollTop - list.clientHeight < 96;
  };

  const acknowledgeConversation = useCallback(
    async (activeConversationId, messageId) => {
      if (!activeConversationId || !messageId) return;
      const key = `${activeConversationId}:${messageId}`;
      if (acknowledgedMessages.current.has(key)) return;
      acknowledgedMessages.current.add(key);
      try {
        await Promise.all([
          chatService.delivered(activeConversationId),
          chatService.read(activeConversationId),
        ]);
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === activeConversationId
              ? { ...conversation, unreadCount: 0 }
              : conversation,
          ),
        );
      } catch {
        acknowledgedMessages.current.delete(key);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    if (!online && user?.id) {
      readPrivateSnapshot(user.id, "chat:conversations")
        .then((snapshot) => {
          if (active) {
            setConversations(snapshot?.value || []);
            if (!snapshot)
              setError(
                "No hay conversaciones descargadas en este dispositivo.",
              );
          }
        })
        .catch(
          () =>
            active &&
            setError("No pudimos recuperar las conversaciones guardadas."),
        )
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }
    chatService
      .conversations({ limit: 50 })
      .then((response) => {
        const items = response.data ?? [];
        if (active) setConversations(items);
        saveSnapshot("chat:conversations", items);
      })
      .catch((requestError) => {
        if (active)
          setError(
            requestError.message || "No pudimos cargar las conversaciones.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [online, user?.id, saveSnapshot]);

  useEffect(() => {
    if (!conversationId) return undefined;
    let active = true;
    if (!online && user?.id) {
      readPrivateSnapshot(user.id, `chat:conversation:${conversationId}`)
        .then((snapshot) => {
          if (!active) return;
          if (!snapshot) {
            setError("No hay mensajes descargados para esta conversación.");
            return;
          }
          setSelected(snapshot.value.conversation);
          setMessages(mergeMessages([], snapshot.value.messages || []));
        })
        .catch(
          () =>
            active && setError("No pudimos recuperar los mensajes guardados."),
        )
        .finally(() => active && setMessageLoading(false));
      return () => {
        active = false;
      };
    }
    Promise.all([
      chatService.conversation(conversationId),
      chatService.messages(conversationId, { limit: 100 }),
    ])
      .then(([conversation, history]) => {
        if (active) {
          const loaded = history.data ?? [];
          setSelected(conversation);
          setMessages(mergeMessages([], loaded));
          saveSnapshot(`chat:conversation:${conversationId}`, {
            conversation,
            messages: loaded.slice(-200),
          });
          const latestReceived = [...loaded]
            .reverse()
            .find((message) => message.senderId !== user?.id);
          if (latestReceived)
            void acknowledgeConversation(conversationId, latestReceived.id);
        }
      })
      .catch((requestError) => {
        if (active)
          setError(
            requestError.message || "No pudimos cargar esta conversación.",
          );
      })
      .finally(() => {
        if (active) setMessageLoading(false);
      });
    return () => {
      active = false;
    };
  }, [conversationId, online, user?.id, acknowledgeConversation, saveSnapshot]);

  useEffect(() => {
    if (!stickToBottom.current || !listRef.current) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (listRef.current)
        listRef.current.scrollTop = listRef.current.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [messages]);
  useEffect(() => {
    stickToBottom.current = true;
  }, [conversationId]);
  useEffect(() => {
    if (!online) return undefined;
    const socket = connectChatSocket();
    const updateConversation = (message) => {
      setConversations((current) => {
        const next = current
          .map((conversation) =>
            conversation.id === message.conversationId
              ? {
                  ...conversation,
                  lastMessage: message,
                  lastMessageAt: message.createdAt,
                  unreadCount:
                    message.senderId !== user?.id &&
                    message.conversationId !== conversationId
                      ? (conversation.unreadCount || 0) + 1
                      : conversation.unreadCount,
                }
              : conversation,
          )
          .sort(
            (a, b) =>
              new Date(b.lastMessageAt || b.createdAt) -
              new Date(a.lastMessageAt || a.createdAt),
          );
        saveSnapshot("chat:conversations", next);
        return next;
      });
    };
    const receiveMessage = (message) => {
      updateConversation(message);
      if (message.conversationId !== conversationId) return;
      setMessages((current) => mergeMessage(current, message));
      if (
        message.senderId !== user?.id &&
        document.visibilityState === "visible"
      ) {
        void acknowledgeConversation(conversationId, message.id);
      }
    };
    const receiveRead = (receipt) => {
      if (
        receipt.conversationId !== conversationId ||
        receipt.userId === user?.id
      )
        return;
      setMessages((current) =>
        current.map((message) =>
          message.senderId === user?.id && !message.readAt
            ? { ...message, readAt: receipt.readAt }
            : message,
        ),
      );
    };
    const receiveDelivered = (receipt) => {
      if (
        receipt.conversationId !== conversationId ||
        receipt.userId === user?.id
      )
        return;
      setMessages((current) =>
        current.map((message) =>
          message.senderId === user?.id && !message.deliveredAt
            ? { ...message, deliveredAt: receipt.deliveredAt }
            : message,
        ),
      );
    };
    const closed = (event) => {
      if (event.conversationId === conversationId)
        setError("Esta conversación fue cerrada.");
    };
    const recover = () => {
      chatService
        .conversations({ limit: 50 })
        .then((response) => setConversations(response.data ?? []))
        .catch(() => {});
      if (conversationId)
        chatService
          .messages(conversationId, { limit: 100 })
          .then((response) =>
            setMessages(mergeMessages([], response.data ?? [])),
          )
          .catch(() => {});
    };
    const unsubscribe = subscribeChatEvents((event, payload) => {
      if (event === "message:new") receiveMessage(payload);
      else if (event === "message:read") receiveRead(payload);
      else if (event === "message:delivered") receiveDelivered(payload);
      else if (event === "conversation:closed") closed(payload);
    });
    socket.on("connect", recover);
    return () => {
      unsubscribe();
      socket.off("connect", recover);
    };
  }, [conversationId, online, user?.id, acknowledgeConversation, saveSnapshot]);
  useEffect(() => {
    if (conversationId && online) return joinConversation(conversationId);
    return undefined;
  }, [conversationId, online]);
  useEffect(() => {
    if (!conversationId || !online) return undefined;
    const refresh = () => {
      chatService
        .messages(conversationId, { limit: 100 })
        .then((response) => setMessages(mergeMessages([], response.data ?? [])))
        .catch(() => {});
    };
    const timer = window.setInterval(refresh, 30_000);
    return () => window.clearInterval(timer);
  }, [conversationId, online]);
  useEffect(() => {
    if (
      !online ||
      status !== "authenticated" ||
      !user?.id ||
      flushingPending.current
    )
      return undefined;
    let active = true;
    flushingPending.current = true;
    const flush = async () => {
      try {
        const snapshot = await readPrivateSnapshot(user.id, "chat:pending");
        const pending = snapshot?.value || [];
        const remaining = [];
        for (const item of pending) {
          try {
            const saved = await chatService.send(
              item.conversationId,
              item.body,
              item.clientMessageId,
            );
            if (active && item.conversationId === conversationId)
              setMessages((current) =>
                mergeMessage(
                  current.filter((message) => message.id !== item.id),
                  saved,
                ),
              );
          } catch {
            remaining.push(item);
          }
        }
        if (active)
          await savePrivateSnapshot(user.id, "chat:pending", remaining);
      } catch {
        /* Access may be locked or the server may still be unavailable. */
      } finally {
        flushingPending.current = false;
      }
    };
    void flush();
    return () => {
      active = false;
    };
  }, [online, status, user?.id, conversationId]);
  const visible = conversations.filter((conversation) =>
    displayName(conversation.otherUser)
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const send = async (event) => {
    event.preventDefault();
    const body = text.trim();
    if (!body || !conversationId || messageLoading) return;
    setMessageLoading(true);
    setError("");
    try {
      const clientMessageId = newClientId();
      stickToBottom.current = true;
      if (!online) {
        const pending = {
          id: `local:${clientMessageId}`,
          conversationId,
          senderId: user?.id,
          clientMessageId,
          body,
          createdAt: new Date().toISOString(),
          pending: true,
        };
        const snapshot = await readPrivateSnapshot(user.id, "chat:pending");
        await savePrivateSnapshot(user.id, "chat:pending", [
          ...(snapshot?.value || []),
          pending,
        ]);
        setMessages((current) => mergeMessage(current, pending));
        setText("");
        return;
      }
      const saved = await chatService.send(
        conversationId,
        body,
        clientMessageId,
      );
      setMessages((current) => mergeMessage(current, saved));
      setText("");
    } catch (requestError) {
      setError(requestError.message || "No pudimos enviar el mensaje.");
    } finally {
      setMessageLoading(false);
    }
  };
  const other = selected?.otherUser;
  const conversationClosed = selected?.status === "closed";
  const blockOtherUser = async () => {
    if (!other?.userId || blocking) return;
    setBlocking(true);
    setError("");
    try {
      await safetyService.block(other.userId);
      setBlockDialogOpen(false);
      setSelected((current) => current ? { ...current, status: "closed", closedReason: "blocked" } : current);
      setConversations((current) => current.map((conversation) => conversation.id === selected?.id ? { ...conversation, status: "closed", closedReason: "blocked" } : conversation));
    } catch (requestError) {
      setError(requestError.message || "No pudimos bloquear a este usuario.");
    } finally { setBlocking(false); }
  };

  return (
    <div>
      <header className="rounded-3xl border border-line/70 bg-white p-5 shadow-sm">
        <p className="text-xs font-semibold tracking-wide text-brand-500 uppercase">
          Mensajes
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold sm:text-3xl">
          Conversaciones que acercan.
        </h1>
        <p className="mt-2 text-sm text-muted">
          Tus conversaciones se consultan directamente desde el servidor.
        </p>
      </header>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <div className="mt-5 grid h-[calc(100dvh-13rem)] min-h-[28rem] overflow-hidden rounded-3xl border border-line/70 bg-white shadow-sm lg:h-[640px] lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside
          className={`${conversationId ? "hidden lg:flex" : "flex"} min-h-0 flex-col border-r border-line/60`}
        >
          <div className="p-4">
            <label className="flex items-center gap-2 rounded-xl bg-brand-50 px-3.5">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar conversación"
                className="h-11 min-w-0 flex-1 bg-transparent outline-none"
              />
            </label>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {loading ? (
              <li className="p-5 text-sm text-muted">
                Cargando conversaciones…
              </li>
            ) : (
              visible.map((conversation) => (
                <li key={conversation.id}>
                  <Link
                    to={`/mensajes/${conversation.id}`}
                    className={`flex items-center gap-3 border-b border-line/50 px-4 py-3.5 ${conversation.id === conversationId ? "bg-brand-100/70" : "hover:bg-brand-50"}`}
                  >
                    <ProfileAvatar
                      name={displayName(conversation.otherUser)}
                      photoViewUrl={conversation.otherUser?.photoViewUrl}
                      size="size-11"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-2">
                        <p className="truncate text-sm font-semibold">
                          {displayName(conversation.otherUser)}
                        </p>
                        <span className="text-[11px] text-muted">
                          {time(conversation.lastMessageAt)}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted">
                        {conversation.lastMessage?.body ||
                          "Sin mensajes todavía"}
                      </p>
                    </div>
                    {conversation.unreadCount > 0 && (
                      <span className="rounded-full bg-brand-500 px-1.5 text-[10px] text-white">
                        {conversation.unreadCount}
                      </span>
                    )}
                  </Link>
                </li>
              ))
            )}
            {!loading && !visible.length && (
              <li className="p-6 text-center text-sm text-muted">
                No tienes conversaciones todavía.
              </li>
            )}
          </ul>
        </aside>
        <section
          className={`${conversationId ? "flex" : "hidden lg:flex"} min-h-0 flex-col`}
        >
          {selected ? (
            <>
              <header className="flex items-center gap-3 border-b border-line/60 px-4 py-3">
                <Link
                  to="/mensajes"
                  className="grid size-9 place-items-center rounded-xl hover:bg-brand-50 lg:hidden"
                >
                  <ArrowLeft size={18} />
                </Link>
                <ProfileAvatar name={displayName(other)} photoViewUrl={other?.photoViewUrl} size="size-11" />
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">
                    {displayName(other)}
                  </h2>
                  <p className="text-xs text-muted">
                    {selected.kind === "roommate"
                      ? "Match de roomies"
                      : "Consulta de alojamiento"}
                  </p>
                </div>
                <button type="button" onClick={() => setBlockDialogOpen(true)} disabled={blocking || conversationClosed} className="ml-auto rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-700 disabled:opacity-50" title="Bloquear usuario" aria-label="Bloquear usuario"><Ban size={18} /></button>
              </header>
              {conversationClosed && <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">Esta conversación está cerrada{selected?.closedReason === "blocked" ? " por bloqueo" : ""}. El historial permanece disponible.</div>}
              {!online && (
                <div className="flex gap-2 border-b border-brand-500/20 bg-brand-100/70 px-4 py-3 text-xs text-brand-700">
                  <WifiOff size={16} />
                  Sin conexión: no puedes enviar mensajes hasta reconectar.
                </div>
              )}
              <div
                ref={listRef}
                onScroll={handleMessageScroll}
                className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-brand-50/40 p-4"
              >
                {messageLoading && !messages.length ? (
                  <p className="text-center text-sm text-muted">
                    Cargando mensajes…
                  </p>
                ) : (
                  messages.map((message) => (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      own={message.senderId === user?.id}
                    />
                  ))
                )}
                {!messageLoading && !messages.length && (
                  <p className="py-10 text-center text-sm text-muted">
                    Empieza la conversación con un hola.
                  </p>
                )}
              </div>
              <form
                onSubmit={send}
                className="flex gap-2 border-t border-line/60 p-3"
              >
                <input
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  disabled={messageLoading || conversationClosed}
                  placeholder={
                    conversationClosed
                      ? "Esta conversación está cerrada"
                      : online
                      ? "Escribe un mensaje…"
                      : "Escribe un mensaje pendiente…"
                  }
                  className="h-11 min-w-0 flex-1 rounded-xl bg-brand-50 px-4 outline-none"
                />
                <button
                  type="submit"
                  disabled={!text.trim() || messageLoading || conversationClosed}
                  className="grid size-11 place-items-center rounded-xl bg-brand-500 text-white disabled:bg-brand-100 disabled:text-brand-500"
                >
                  <Send size={18} />
                </button>
              </form>
            </>
          ) : (
            <div className="grid flex-1 place-items-center p-6 text-center">
              <div>
                <MessageCircle className="mx-auto text-brand-700" />
                <p className="mt-3 font-semibold">
                  Selecciona una conversación
                </p>
                <p className="mt-1 text-sm text-muted">
                  Tus mensajes no se guardan en la caché pública.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
      <ConfirmDialog open={blockDialogOpen} title="Bloquear usuario" description={`Se cerrarán las interacciones con ${displayName(other)} y se conservará el historial de conversación.`} confirmLabel="Bloquear" busy={blocking} onCancel={() => setBlockDialogOpen(false)} onConfirm={blockOtherUser} />
    </div>
  );
}

function MessageBubble({ message, own }) {
  return (
    <div className={`flex ${own ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${own ? "rounded-br-md bg-brand-500 text-white" : "rounded-bl-md border border-line bg-white"}`}
      >
        <p>{message.body || "Imagen adjunta"}</p>
        <p
          className={`mt-1 flex justify-end gap-1 text-[11px] ${own ? "text-white/80" : "text-muted"}`}
        >
          {time(message.createdAt)}
          {message.pending ? (
            <>
              <Clock3 size={12} />
              Pendiente
            </>
          ) : (
            own && <CheckCheck size={12} />
          )}
        </p>
      </div>
    </div>
  );
}
