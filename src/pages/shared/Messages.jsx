import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  MessageCircle,
  Send,
  Search,
  ArrowLeft,
  UserRound,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  Paperclip,
  Image as ImageIcon,
  Smile,
  CheckCheck,
  ShieldCheck,
  FileText,
  X,
  ExternalLink,
  Flag,
} from "lucide-react";
import { motion } from "framer-motion";
import RoleNavbar from "../../components/layout/RoleNavbar";
import { useAuth } from "../../context/AuthContext";
import api from "../../api/client";

const unwrap = (data) =>
  Array.isArray(data) ? data : data?.results || data?.conversations || [];

const QUICK_EMOJIS = ["👋", "👍", "✅", "🙏", "😊", "🕒", "📍", "💬"];

function isImageAttachment(url = "", name = "") {
  const target = (name || url).toLowerCase();
  return /\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/.test(target);
}

export default function Messages() {
  const { user, activeRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedConvId = searchParams.get("conversation");

  const isOrgMode =
    activeRole === "organization" || activeRole === "org_manager";
  const scope = isOrgMode ? "organization" : "personal";
  const activeOrgId = isOrgMode ? user?.organizations?.[0]?.id : null;

  const dashboardPath =
    {
      customer: "/customer",
      worker: "/worker",
      organization: "/organization",
      org_manager: "/organization",
      admin: "/admin",
    }[activeRole] || "/customer";

  const [conversations, setConversations] = useState([]);
  const [bookedClients, setBookedClients] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [attachmentPreview, setAttachmentPreview] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(
    Boolean(requestedConvId),
  );

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);

  const loadConversations = useCallback(
    async (isSilent = false) => {
      if (!isSilent) setLoading(true);
      else setRefreshing(true);

      try {
        const params = { scope };
        if (activeOrgId) params.organization_id = activeOrgId;

        const [convRes, clientsRes] = await Promise.allSettled([
          api.get("/api/v1/chat/conversations/", { params }),
          isOrgMode
            ? api.get("/api/v1/chat/booked-customers/", {
                params: activeOrgId ? { organization_id: activeOrgId } : {},
              })
            : Promise.resolve({ data: [] }),
        ]);

        if (convRes.status === "fulfilled") {
          const items = unwrap(convRes.value.data);
          setConversations(items);
          setSelected((current) => {
            if (requestedConvId) {
              const found = items.find(
                (c) => String(c.id || c.pk) === String(requestedConvId),
              );
              if (found) return found;
            }
            if (current) {
              const refreshed = items.find(
                (c) =>
                  String(c.id || c.pk) === String(current.id || current.pk),
              );
              if (refreshed) return refreshed;
            }
            return items[0] || null;
          });
          setError("");
        } else {
          throw convRes.reason;
        }

        if (clientsRes.status === "fulfilled") {
          setBookedClients(unwrap(clientsRes.value.data));
        }
      } catch (err) {
        setError(
          err?.response?.data?.detail ||
            err?.response?.data?.error?.message ||
            "Your messages could not be loaded right now.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [scope, activeOrgId, isOrgMode, requestedConvId],
  );

  const loadMessages = useCallback(async (conversation) => {
    if (!conversation) {
      setMessages([]);
      return;
    }
    const id = conversation.id || conversation.pk;
    try {
      const { data } = await api.get(
        `/api/v1/chat/conversations/${id}/messages/`,
      );
      setMessages(unwrap(data?.messages ?? data));
      setError("");
    } catch (err) {
      setMessages([]);
      setError(
        err.response?.data?.detail ||
          err.response?.data?.error?.message ||
          "This conversation's messages could not be loaded.",
      );
    }
  }, []);

  useEffect(() => {
    setSelected(null);
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    loadMessages(selected);
  }, [selected, loadMessages]);

  useEffect(() => {
    const timer = setInterval(() => {
      loadConversations(true);
      if (selected) loadMessages(selected);
    }, 5000);
    return () => clearInterval(timer);
  }, [loadConversations, loadMessages, selected]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const selectConversation = (item) => {
    const id = item.id || item.pk;
    setSelected(item);
    setMobileShowThread(true);
    setSearchParams({ conversation: String(id) });
  };

  const openBookedClientChat = async (client) => {
    try {
      const { data } = await api.post("/api/v1/chat/conversations/start/", {
        organization_id: client.organization_id,
        customer_id: client.customer_id,
      });
      await loadConversations(true);
      selectConversation(data);
    } catch (err) {
      setError(
        err.response?.data?.detail || "Could not open chat with this client.",
      );
    }
  };

  const handlePickFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachment(file);
    if (file.type.startsWith("image/")) {
      setAttachmentPreview(URL.createObjectURL(file));
    } else {
      setAttachmentPreview("");
    }
    e.target.value = "";
  };

  const clearAttachment = () => {
    setAttachment(null);
    setAttachmentPreview("");
  };

  const send = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if ((!text && !attachment) || !selected) return;
    setSending(true);
    try {
      const id = selected.id || selected.pk;
      let res;
      if (attachment) {
        const fd = new FormData();
        if (text) fd.append("text", text);
        fd.append("attachment", attachment);
        res = await api.post(`/api/v1/chat/conversations/${id}/send/`, fd);
      } else {
        res = await api.post(`/api/v1/chat/conversations/${id}/send/`, {
          text,
        });
      }
      const created =
        res.data?.message && typeof res.data.message === "object"
          ? res.data.message
          : res.data?.data || res.data;
      setMessages((old) => [...old, created]);
      setDraft("");
      clearAttachment();
      setShowEmoji(false);
      setError("");
      loadConversations(true);
    } catch (err) {
      const errData = err.response?.data;
      setError(
        errData?.detail ||
          errData?.error?.message ||
          "Message could not be sent. Please try again.",
      );
    } finally {
      setSending(false);
    }
  };

  const filtered = conversations.filter((item) =>
    (item.name || item.title || item.organization_name || "Conversation")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );

  const selectedName =
    selected?.name ||
    selected?.title ||
    selected?.organization_name ||
    "Conversation";

  const reportUrl = selected
    ? isOrgMode
      ? `/report?type=user&id=${selected.customer_id}&name=${encodeURIComponent(selectedName)}`
      : `/report?type=organization&id=${selected.organization_id}&name=${encodeURIComponent(selectedName)}`
    : "/report";

  return (
    <div className="min-h-screen bg-slate-50">
      <RoleNavbar />

      <main className="lg:ml-64 p-3 sm:p-4 lg:p-5 max-w-7xl mx-auto space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={dashboardPath}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-teal-700 transition"
            >
              <ArrowLeft size={15} />
              Back
            </Link>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-100">
              {isOrgMode ? "Organization Inbox" : "Personal Messages"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              loadConversations(true);
              if (selected) loadMessages(selected);
            }}
            disabled={refreshing}
            className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs px-3.5 py-2 font-bold inline-flex items-center gap-2 shadow-sm transition"
          >
            <RefreshCw
              size={14}
              className={refreshing ? "animate-spin text-teal-600" : ""}
            />
            <span>{refreshing ? "Syncing..." : "Sync"}</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900 flex items-center gap-2.5"
          >
            <AlertCircle size={16} className="text-amber-600 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {/* Split-Pane Messenger Container */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="grid lg:grid-cols-[330px_1fr] h-[calc(100vh-110px)] min-h-[540px] bg-[#0B1F33] rounded-3xl border border-slate-200 overflow-hidden shadow-lg"
        >
          {/* Left Sidebar (QueueLess Navy theme) */}
          <aside
            className={`bg-[#0E2439] text-white border-r border-white/10 flex flex-col min-h-0 ${
              mobileShowThread ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="p-4 sm:p-5 space-y-3.5 border-b border-white/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <h1 className="text-xl font-black tracking-tight text-white">
                    Chats
                  </h1>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/25">
                    Messenger
                  </span>
                </div>
                <ShieldCheck size={18} className="text-teal-300" />
              </div>

              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  className="w-full rounded-full bg-[#16334E] border border-white/10 pl-10 pr-4 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-400"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search Messenger..."
                />
              </div>

              {isOrgMode && bookedClients.length > 0 && (
                <div className="pt-1 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-teal-300">
                    Booked Clients · Message First
                  </p>
                  <div className="flex items-center gap-3 overflow-x-auto pb-1 scrollbar-none">
                    {bookedClients.map((c) => (
                      <button
                        key={`${c.organization_id}-${c.customer_id}`}
                        type="button"
                        onClick={() => openBookedClientChat(c)}
                        className="flex flex-col items-center gap-1 shrink-0 group w-14"
                        title={`Message ${c.name} (${c.last_service})`}
                      >
                        <div className="relative">
                          <div className="w-11 h-11 rounded-full bg-[#16334E] border-2 border-teal-400/60 group-hover:border-teal-300 overflow-hidden flex items-center justify-center font-bold text-sm text-teal-200">
                            {c.avatar_url ? (
                              <img
                                src={c.avatar_url}
                                alt={c.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              c.name[0]?.toUpperCase() || "C"
                            )}
                          </div>
                          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0E2439]" />
                        </div>
                        <span className="text-[11px] text-slate-200 truncate w-full text-center">
                          {c.name.split(" ")[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
              {loading ? (
                <div className="py-12 text-center text-xs text-slate-300">
                  Loading conversations...
                </div>
              ) : filtered.length > 0 ? (
                filtered.map((item) => {
                  const id = item.id || item.pk;
                  const active = (selected?.id || selected?.pk) === id;
                  const title =
                    item.name ||
                    item.title ||
                    item.organization_name ||
                    "Conversation";
                  const preview =
                    item.last_message ||
                    item.last_message_text ||
                    "Tap to start chatting";
                  const unread = Number(item.unread_count || 0);

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectConversation(item)}
                      className={`w-full p-3 rounded-2xl text-left flex items-center gap-3 transition ${
                        active
                          ? "bg-[#16435E] ring-1 ring-teal-400/40 shadow-sm"
                          : "hover:bg-white/5"
                      }`}
                    >
                      <div className="relative shrink-0">
                        <div className="w-11 h-11 rounded-full bg-[#16334E] border border-white/15 overflow-hidden flex items-center justify-center text-teal-300 font-bold">
                          {item.avatar_url ? (
                            <img
                              src={item.avatar_url}
                              alt={title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UserRound size={18} />
                          )}
                        </div>
                        <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0E2439]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-sm text-white truncate">
                            {title}
                          </p>
                          {item.last_message_at && (
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {new Date(
                                item.last_message_at,
                              ).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-xs text-slate-300 truncate">
                            {preview}
                          </p>
                          {unread > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-teal-500 text-[#0B1F33] text-[10px] font-black shrink-0">
                              {unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="p-8 text-center space-y-2.5 text-slate-300">
                  <MessageCircle
                    size={28}
                    className="mx-auto text-teal-400/60"
                  />
                  <p className="font-bold text-sm text-white">
                    No conversations yet
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {isOrgMode
                      ? "Customers who message you or book an appointment will appear here."
                      : "Open any business profile and click Message to start a chat."}
                  </p>
                </div>
              )}
            </div>
          </aside>

          {/* Right Thread Area */}
          <section
            className={`flex flex-col bg-[#0B1F33] text-white min-h-0 ${
              mobileShowThread ? "flex" : "hidden lg:flex"
            }`}
          >
            {selected ? (
              <>
                <header className="px-4 sm:px-6 py-3.5 bg-[#0E2439] border-b border-white/10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      className="lg:hidden p-2 rounded-xl border border-white/10 text-slate-200 hover:bg-white/10"
                      aria-label="Back to conversations"
                    >
                      <ChevronLeft size={16} />
                    </button>

                    <div className="relative shrink-0">
                      <div className="w-10 h-10 rounded-full bg-[#16334E] border border-white/15 overflow-hidden flex items-center justify-center text-teal-300">
                        {selected.avatar_url ? (
                          <img
                            src={selected.avatar_url}
                            alt={selectedName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <UserRound size={18} />
                        )}
                      </div>
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0E2439]" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="font-bold text-white text-sm truncate">
                          {selectedName}
                        </h2>
                        {selected.is_verified && (
                          <ShieldCheck
                            size={14}
                            className="text-teal-300 shrink-0"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-emerald-300 truncate">
                        • Active now ·{" "}
                        {selected.subtitle || "QueueLess Messaging"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isOrgMode && selected.organization_id && (
                      <Link
                        to={`/customer/org/${selected.organization_id}`}
                        className="text-xs font-bold text-teal-300 hover:text-teal-200 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-white/5 transition"
                      >
                        <span>View Venue</span>
                        <ExternalLink size={13} />
                      </Link>
                    )}
                    <Link
                      to={reportUrl}
                      className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition"
                      title="Report user or business"
                    >
                      <Flag size={15} />
                    </Link>
                  </div>
                </header>

                {/* Status Strip */}
                <div className="px-5 py-2 bg-[#102A43] border-b border-white/10 flex items-center justify-between text-[11px] text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-teal-300" />
                    <span>
                      QueueLess Protected · Instant email &amp; mobile push
                      alerts
                    </span>
                  </div>
                </div>

                {/* Messages Feed */}
                <div className="flex-1 p-4 sm:p-6 space-y-3 overflow-y-auto">
                  {messages.length > 0 ? (
                    messages.map((message, index) => {
                      const mine = Boolean(
                        message.is_me || message.is_mine || message.is_sender,
                      );
                      const bodyText =
                        message.text ||
                        message.content ||
                        message.message ||
                        message.body ||
                        "";
                      const attUrl = message.attachment_url || "";
                      const attName = message.attachment_name || "Attachment";
                      const isImg =
                        attUrl && isImageAttachment(attUrl, attName);

                      return (
                        <div
                          key={message.id || index}
                          className={`flex flex-col ${
                            mine ? "items-end" : "items-start"
                          }`}
                        >
                          <div
                            className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm space-y-2 ${
                              mine
                                ? "bg-teal-600 text-white rounded-br-md"
                                : "bg-[#16334E] border border-white/10 text-slate-100 rounded-bl-md"
                            }`}
                          >
                            {isImg && (
                              <a
                                href={attUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="block rounded-xl overflow-hidden bg-black/20"
                              >
                                <img
                                  src={attUrl}
                                  alt={attName}
                                  className="max-h-64 w-auto object-contain rounded-xl"
                                />
                              </a>
                            )}

                            {attUrl && !isImg && (
                              <a
                                href={attUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2 text-xs font-semibold hover:bg-black/30 transition"
                              >
                                <FileText size={15} />
                                <span className="truncate">{attName}</span>
                              </a>
                            )}

                            {attUrl && (
                              <p className="text-[11px] opacity-85 truncate">
                                {attName}
                              </p>
                            )}

                            {bodyText && (
                              <p className="whitespace-pre-wrap">{bodyText}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-slate-400">
                            {message.created_at && (
                              <span>
                                {new Date(
                                  message.created_at,
                                ).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            )}
                            {mine && (
                              <CheckCheck
                                size={12}
                                className={
                                  message.is_read
                                    ? "text-teal-300"
                                    : "text-slate-500"
                                }
                              />
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="h-full min-h-64 flex items-center justify-center text-center">
                      <div className="space-y-2">
                        <MessageCircle
                          size={30}
                          className="mx-auto text-teal-400/50"
                        />
                        <p className="text-sm font-medium text-slate-300">
                          Your conversation starts here.
                        </p>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Attachment Preview Bar */}
                {attachment && (
                  <div className="px-4 py-2.5 bg-[#0E2439] border-t border-white/10 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {attachmentPreview ? (
                        <img
                          src={attachmentPreview}
                          alt={attachment.name}
                          className="w-10 h-10 rounded-lg object-cover border border-white/15"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-[#16334E] flex items-center justify-center text-teal-300">
                          <FileText size={18} />
                        </div>
                      )}
                      <span className="text-xs font-semibold text-slate-200 truncate">
                        {attachment.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={clearAttachment}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}

                {/* Emoji Picker Bar */}
                {showEmoji && (
                  <div className="px-4 py-2 bg-[#0E2439] border-t border-white/10 flex items-center gap-2">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setDraft((d) => `${d}${em}`)}
                        className="text-lg hover:scale-110 transition px-1"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                {/* Composer */}
                <form
                  onSubmit={send}
                  className="p-3 sm:p-4 border-t border-white/10 bg-[#0E2439] flex items-center gap-2"
                >
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePickFile}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={handlePickFile}
                  />

                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="p-2 rounded-xl text-teal-300 hover:bg-white/10 transition"
                    title="Send image"
                  >
                    <ImageIcon size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 rounded-xl text-teal-300 hover:bg-white/10 transition"
                    title="Attach file"
                  >
                    <Paperclip size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEmoji((v) => !v)}
                    className="p-2 rounded-xl text-teal-300 hover:bg-white/10 transition"
                    title="Emoji"
                  >
                    <Smile size={18} />
                  </button>

                  <input
                    className="flex-1 rounded-full bg-[#16334E] border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-400"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Aa"
                  />
                  <button
                    type="submit"
                    disabled={sending || (!draft.trim() && !attachment)}
                    className="p-3 rounded-full bg-teal-600 hover:bg-teal-500 text-white transition shadow-sm disabled:opacity-45"
                    aria-label="Send message"
                  >
                    <Send size={16} />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-center p-8">
                <div className="space-y-3">
                  <MessageCircle
                    size={38}
                    className="mx-auto text-teal-400/50"
                  />
                  <p className="font-bold text-white text-sm">
                    Select a conversation
                  </p>
                  <p className="text-xs text-slate-400 max-w-xs">
                    Choose a conversation from the left, or click a booked
                    client above to start messaging.
                  </p>
                </div>
              </div>
            )}
          </section>
        </motion.section>
      </main>
    </div>
  );
}
