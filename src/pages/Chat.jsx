import { useState, useEffect, useRef, useCallback } from "react";
import EmojiPicker from "emoji-picker-react";
import { useAuth } from "../contexts/AuthContext";
import { supabase } from "../lib/supabase";
import { Link } from "react-router-dom";
import { isOnline } from "../shared/lib/onlineStatus";

const getInitials = (name, email) => {
  if (name) return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
  return (email || "U")[0].toUpperCase();
};

// Avatar component that shows photo if available, else colored initials
const Avatar = ({ user, size = "md", showOnline = false }) => {
  const sz = size === "sm" ? "w-7 h-7 text-xs" : size === "lg" ? "w-11 h-11 text-sm" : "w-9 h-9 text-xs";
  const online = showOnline && isOnline(user?.last_seen);
  return (
    <div className={`${sz} ${user?.avatar_url ? '' : roleColor(user?.role)} rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden relative`}>
      {user?.avatar_url
        ? <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
        : <span className="text-white font-bold">{getInitials(user?.full_name, user?.email)}</span>
      }
      {showOnline && (
        <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white ${online ? 'bg-green-400' : 'bg-gray-300'}`} />
      )}
    </div>
  );
};
const roleColor = (role) => {
  if (role === "admin") return "bg-red-500";
  if (role === "alumni") return "bg-orange-500";
  return "bg-blue-500";
};
const fmtTime = (ts) => {
  if (!ts) return "";
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
};

function Chat() {
  const { profile, user, session } = useAuth();
  // Get the real auth user id from session first, fallback to profile
  const me = session?.user?.id || profile?.id || user?.id;
  const myRole = profile?.role || "student";
  const userCache = useRef({});

  const [contacts, setContacts] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loadingConvs, setLoadingConvs] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState("");
  const [contactSearch, setContactSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [dbReady, setDbReady] = useState(true);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const emojiRef = useRef(null);
  const realtimeSub = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  useEffect(() => {
    const h = (e) => { if (emojiRef.current && !emojiRef.current.contains(e.target)) setShowEmoji(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  // Load only connected users (accepted connections) as contacts
  useEffect(() => {
    if (!me) return;
    (async () => {
      try {
        // Get accepted connections
        const { data: connData } = await supabase
          .from("connections")
          .select("requester_id, receiver_id")
          .eq("status", "accepted")
          .or(`requester_id.eq.${me},receiver_id.eq.${me}`);

        if (!connData || connData.length === 0) {
          setContacts([]);
          return;
        }

        // Extract the other user's ID from each connection
        const connectedIds = connData.map(c =>
          c.requester_id === me ? c.receiver_id : c.requester_id
        );

        const { data, error: err } = await supabase
          .from("users")
          .select("id,full_name,email,role,avatar_url,last_seen")
          .in("id", connectedIds)
          .order("full_name");

        if (err) throw err;
        const list = data || [];
        list.forEach(u => { userCache.current[u.id] = u; });
        if (profile) userCache.current[me] = { id: me, full_name: profile.full_name, email: profile.email || user?.email, role: myRole };
        setContacts(list);
      } catch (e) { console.error("contacts load error:", e); }
    })();
  }, [me, myRole]);

  const resolveUser = useCallback(async (id) => {
    if (!id) return null;
    if (userCache.current[id]) return userCache.current[id];
    const { data } = await supabase.from("users").select("id,full_name,email,role,avatar_url,last_seen").eq("id", id).maybeSingle();
    if (data) userCache.current[id] = data;
    return data || { id, full_name: "Unknown", email: "", role: "student" };
  }, []);

  const loadConversations = useCallback(async () => {
    if (!me) return;
    setLoadingConvs(true);
    try {
      const { data, error: err } = await supabase
        .from("conversations")
        .select("id,last_message,last_message_at,participant_1,participant_2")
        .or(`participant_1.eq.${me},participant_2.eq.${me}`)
        .order("last_message_at", { ascending: false });
      if (err) { if (err.code === "42P01") setDbReady(false); throw err; }

      // Deduplicate by the pair of participants (keep latest)
      const seen = new Set();
      const unique = [];
      for (const c of (data || [])) {
        const key = [c.participant_1, c.participant_2].sort().join(":");
        if (!seen.has(key)) { seen.add(key); unique.push(c); }
      }

      const convs = await Promise.all(unique.map(async (c) => {
        const p1 = await resolveUser(c.participant_1);
        const p2 = await resolveUser(c.participant_2);
        return { ...c, p1, p2 };
      }));
      setConversations(convs);
    } catch (e) { console.error("loadConversations error:", e); }
    finally { setLoadingConvs(false); }
  }, [me, resolveUser]);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  // Also retrigger if me was undefined on first render
  useEffect(() => {
    if (me) loadConversations();
  }, [me]);

  const loadMessages = useCallback(async (convId) => {
    if (!convId) return;
    setLoadingMsgs(true);
    try {
      const { data, error: err } = await supabase
        .from("chat_messages")
        .select("id,content,sender_id,is_read,created_at")
        .eq("conversation_id", convId)
        .order("created_at", { ascending: true });
      if (err) throw err;
      const msgs = await Promise.all((data || []).map(async (m) => {
        const sender = await resolveUser(m.sender_id);
        return { ...m, sender };
      }));
      setMessages(msgs);
      // mark incoming as read
      await supabase.from("chat_messages").update({ is_read: true })
        .eq("conversation_id", convId).neq("sender_id", me);
    } catch (e) {
      console.error("loadMessages error:", e);
      setError("Could not load messages: " + e.message);
    } finally { setLoadingMsgs(false); }
  }, [me, resolveUser]);

  // Realtime subscription — keyed only on convId so both users share same channel
  useEffect(() => {
    if (!activeConv?.id) return;
    realtimeSub.current?.unsubscribe();
    const channel = supabase
      .channel("conv_" + activeConv.id)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "chat_messages",
        filter: "conversation_id=eq." + activeConv.id
      }, async (payload) => {
        const raw = payload.new;
        // skip if we already have it (optimistic)
        setMessages(prev => {
          if (prev.find(m => m.id === raw.id)) return prev;
          // resolve sender async then update
          resolveUser(raw.sender_id).then(sender => {
            setMessages(p => p.find(m => m.id === raw.id) ? p : [...p, { ...raw, sender }]);
          });
          return prev;
        });
        if (raw.sender_id !== me) {
          await supabase.from("chat_messages").update({ is_read: true }).eq("id", raw.id);
        }
        loadConversations();
      })
      .subscribe();
    realtimeSub.current = channel;
    return () => { channel.unsubscribe(); };
  }, [activeConv?.id, me, resolveUser, loadConversations]);

  // Find or create conversation, then open it
  const getOrCreateConv = async (contactId) => {
    // Check both orderings
    const { data: rows } = await supabase
      .from("conversations")
      .select("id,last_message,last_message_at,participant_1,participant_2")
      .or(`and(participant_1.eq.${me},participant_2.eq.${contactId}),and(participant_1.eq.${contactId},participant_2.eq.${me})`);

    if (rows && rows.length > 0) return rows[0];

    // Create new
    const { data: nc, error: err } = await supabase
      .from("conversations")
      .insert({ participant_1: me, participant_2: contactId })
      .select("id,last_message,last_message_at,participant_1,participant_2")
      .single();
    if (err) throw err;
    return nc;
  };

  const openChat = async (contact) => {
    setShowNew(false); setContactSearch(""); setMessages([]); setError("");
    setTimeout(() => inputRef.current?.focus(), 100);
    try {
      const conv = await getOrCreateConv(contact.id);
      const p1 = await resolveUser(conv.participant_1);
      const p2 = await resolveUser(conv.participant_2);
      setActiveConv({ ...conv, p1, p2, other: contact });
      loadConversations();
      // loadMessages triggered by useEffect on activeConv.id
    } catch (e) { console.error(e); setError("Could not open chat: " + e.message); }
  };

  const selectConv = (conv) => {
    const other = conv.p1?.id === me ? conv.p2 : conv.p1;
    setActiveConv({ ...conv, other });
    setMessages([]);
    setError("");
  };

  // Load messages whenever activeConv.id changes
  useEffect(() => {
    if (activeConv?.id) loadMessages(activeConv.id);
  }, [activeConv?.id]);

  const sendMessage = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || sending || !activeConv) return;
    setInput(""); setSending(true); setError(""); setShowEmoji(false);
    try {
      let convId = activeConv.id;
      if (!convId) {
        const conv = await getOrCreateConv(activeConv.other.id);
        convId = conv.id;
        setActiveConv(prev => ({ ...prev, id: convId }));
      }
      // Optimistic
      const opt = {
        id: "opt_" + Date.now(), content: text, sender_id: me, is_read: false,
        created_at: new Date().toISOString(),
        sender: { id: me, full_name: profile?.full_name, email: user?.email, role: myRole },
        optimistic: true
      };
      setMessages(prev => [...prev, opt]);

      const { data: msg, error: err } = await supabase
        .from("chat_messages")
        .insert({ conversation_id: convId, sender_id: me, content: text })
        .select("id,content,sender_id,is_read,created_at").single();
      if (err) throw err;

      const sender = await resolveUser(msg.sender_id);
      setMessages(prev => prev.map(m => m.id === opt.id ? { ...msg, sender } : m));

      await supabase.from("conversations")
        .update({ last_message: text, last_message_at: new Date().toISOString() })
        .eq("id", convId);
      loadConversations();
    } catch (e) {
      console.error(e);
      setInput(text);
      setMessages(prev => prev.filter(m => !m.optimistic));
      setError("Failed to send: " + (e.message || "error"));
    } finally { setSending(false); }
  };

  const handleKey = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } };
  const onEmojiClick = (d) => { setInput(prev => prev + d.emoji); inputRef.current?.focus(); };

  const filteredConvs = conversations.filter(c => {
    const o = c.p1?.id === me ? c.p2 : c.p1;
    return (o?.full_name || o?.email || "").toLowerCase().includes(search.toLowerCase());
  });
  const filteredContacts = contacts.filter(c =>
    (c.full_name || c.email || "").toLowerCase().includes(contactSearch.toLowerCase())
  );

  return (
    <div className="flex h-screen bg-white overflow-hidden">
      {/* Sidebar */}
      <div className="w-80 flex-shrink-0 border-r border-gray-200 flex flex-col bg-white">
        <div className="px-4 pt-5 pb-3 border-b border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold text-gray-900">Chats</h2>
            <button onClick={() => { setShowNew(v => !v); setContactSearch(""); }}
              className="w-9 h-9 bg-blue-600 hover:bg-blue-700 text-white rounded-full flex items-center justify-center shadow">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </button>
          </div>
          <div className="relative">
            <svg className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search chats..."
              className="w-full pl-9 pr-3 py-2 bg-gray-100 rounded-xl text-sm focus:outline-none" />
          </div>
        </div>

        {showNew && (
          <div className="border-b border-gray-100 bg-blue-50 px-4 py-3">
            <p className="text-xs font-semibold text-blue-700 mb-2 uppercase">New Chat</p>
            <div className="relative mb-2">
              <svg className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input value={contactSearch} onChange={e => setContactSearch(e.target.value)} placeholder="Search people..."
                className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none" autoFocus />
            </div>
            <div className="max-h-52 overflow-y-auto">
              {filteredContacts.length === 0
                ? <p className="text-xs text-gray-400 text-center py-3">
                    {contacts.length === 0 ? "No accepted connections yet" : "No people found"}
                  </p>
                : filteredContacts.map(c => (
                  <button key={c.id} onClick={() => openChat(c)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white text-left">
                    <Avatar user={c} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{c.full_name || c.email}</p>
                      <p className="text-xs text-gray-500 capitalize">{c.role}</p>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        )}

        {!dbReady && (
          <div className="mx-3 mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-xl text-xs text-yellow-800">
            Run chat-schema.sql in Supabase SQL Editor first.
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {!me || loadingConvs ? (
            <div className="flex justify-center py-10"><div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>
          ) : filteredConvs.length === 0 ? (
            <div className="text-center py-12 px-4">
              <p className="text-sm text-gray-500 font-medium">No chats yet</p>
              <p className="text-xs text-gray-400 mt-1">Click + to start</p>
            </div>
          ) : filteredConvs.map(conv => {
            const other = conv.p1?.id === me ? conv.p2 : conv.p1;
            const isActive = activeConv?.id === conv.id;
            return (
              <button key={conv.id} onClick={() => selectConv(conv)}
                className={"w-full flex items-center gap-3 px-4 py-3 border-b border-gray-50 hover:bg-gray-50 text-left " + (isActive ? "bg-blue-50 border-l-4 border-l-blue-500" : "")}>
                <Avatar user={other} size="lg" showOnline={true} />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-baseline">
                    <p className="text-sm font-semibold text-gray-900 truncate">{other?.full_name || other?.email}</p>
                    <span className="text-xs text-gray-400 ml-2 flex-shrink-0">{fmtTime(conv.last_message_at)}</span>
                  </div>
                  <p className="text-xs text-gray-500 truncate mt-0.5">{conv.last_message || "Start chatting..."}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main area */}
      {!activeConv ? (
        <div className="flex-1 flex items-center justify-center bg-gray-50">
          <div className="text-center">
            <div className="w-24 h-24 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-5">
              <svg className="w-12 h-12 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-gray-800">Your Messages</h3>
            <p className="text-gray-400 text-sm mt-1">Select a chat or click + to start</p>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <div className="bg-white border-b border-gray-200 px-5 py-3 flex items-center gap-3 shadow-sm flex-shrink-0">
            <Avatar user={activeConv.other} size="md" showOnline={true} />
            <div>
              <p className="font-semibold text-gray-900">{activeConv.other?.full_name || activeConv.other?.email}</p>
              <p className={`text-xs ${isOnline(activeConv.other?.last_seen) ? 'text-green-500' : 'text-gray-400'}`}>
                {isOnline(activeConv.other?.last_seen) ? 'Online' : 'Offline'}
              </p>
            </div>
            <span className={"px-2.5 py-0.5 text-xs font-medium rounded-full capitalize " +
              (activeConv.other?.role === "admin" ? "bg-red-100 text-red-700" :
               activeConv.other?.role === "alumni" ? "bg-orange-100 text-orange-700" :
               "bg-blue-100 text-blue-700")}>
              {activeConv.other?.role}
            </span>
            <Link to={`/user/${activeConv.other?.id}`}
              className="ml-auto px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              View Profile
            </Link>
          </div>

          {error && (
            <div className="bg-red-50 border-b border-red-200 px-4 py-2 text-sm text-red-700 flex items-center gap-2">
              {error}
              <button onClick={() => setError("")} className="ml-auto text-red-500">✕</button>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-1" style={{ background: "#efeae2" }}>
            {loadingMsgs ? (
              <div className="flex justify-center py-8"><div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>
            ) : messages.length === 0 ? (
              <div className="flex justify-center pt-8">
                <div className="bg-white/80 rounded-xl px-4 py-2 text-xs text-gray-500 shadow-sm">
                  Say hello to {activeConv.other?.full_name || "them"}
                </div>
              </div>
            ) : messages.map((msg, idx) => {
              const isMine = msg.sender_id === me;
              const nextSame = idx < messages.length - 1 && messages[idx + 1].sender_id === msg.sender_id;
              const prevSame = idx > 0 && messages[idx - 1].sender_id === msg.sender_id;
              return (
                <div key={msg.id} className={"flex " + (isMine ? "justify-end" : "justify-start") + " " + (prevSame ? "mt-0.5" : "mt-3")}>
                  {!isMine && (
                    <div className="w-7 flex-shrink-0 mr-1 self-end">
                      {!nextSame && <Avatar user={msg.sender} size="sm" />}
                    </div>
                  )}
                  <div className={"max-w-xs lg:max-w-md flex flex-col " + (isMine ? "items-end" : "items-start")}>
                    <div className={"px-3.5 py-2 text-sm shadow-sm rounded-2xl " +
                      (isMine ? "bg-[#d9fdd3] text-gray-900 rounded-br-sm" : "bg-white text-gray-900 rounded-bl-sm") +
                      (msg.optimistic ? " opacity-60" : "")}>
                      <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
                    </div>
                    {!nextSame && (
                      <div className={"flex items-center gap-1 mt-0.5 px-1 " + (isMine ? "justify-end" : "justify-start")}>
                        <span className="text-xs text-gray-400">{fmtTime(msg.created_at)}</span>
                        {isMine && (
                          <svg className={"w-3.5 h-3.5 " + (msg.is_read ? "text-blue-500" : "text-gray-400")} fill="currentColor" viewBox="0 0 24 24">
                            <path d="M18 7l-1.41-1.41-6.34 6.34 1.41 1.41L18 7zm4.24-1.41L11.66 16.17 7.48 12l-1.41 1.41L11.66 19l12-12-1.42-1.41zM.41 13.41L6 19l1.41-1.41L1.83 12 .41 13.41z" />
                          </svg>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="bg-white border-t border-gray-200 px-4 py-3 flex-shrink-0 relative">
            {showEmoji && (
              <div ref={emojiRef} className="absolute bottom-16 left-4 z-50 shadow-2xl rounded-2xl overflow-hidden">
                <EmojiPicker onEmojiClick={onEmojiClick} height={380} width={320} previewConfig={{ showPreview: false }} />
              </div>
            )}
            <form onSubmit={sendMessage} className="flex items-end gap-2">
              <button type="button" onClick={() => setShowEmoji(v => !v)}
                className={"w-10 h-10 flex items-center justify-center rounded-full flex-shrink-0 " +
                  (showEmoji ? "bg-yellow-100 text-yellow-600" : "text-gray-500 hover:bg-gray-100")}>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>
              <div className="flex-1 bg-gray-100 rounded-2xl px-4 py-2.5 flex items-end min-h-[44px]">
                <textarea ref={inputRef} value={input}
                  onChange={e => {
                    setInput(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
                  }}
                  onKeyDown={handleKey} placeholder="Type a message" rows={1}
                  className="flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-500 focus:outline-none resize-none leading-relaxed"
                  style={{ minHeight: "24px", maxHeight: "120px" }} />
              </div>
              <button type="submit" disabled={!input.trim() || sending}
                className="w-11 h-11 bg-green-500 hover:bg-green-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-full flex items-center justify-center shadow flex-shrink-0">
                {sending
                  ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  : <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" style={{ transform: "rotate(45deg) translateX(1px)" }}>
                      <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                    </svg>
                }
              </button>
            </form>
            <p className="text-xs text-gray-400 mt-1.5 ml-12">Enter to send - Shift+Enter for new line</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default Chat;
