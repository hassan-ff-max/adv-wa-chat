import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowLeft,
  Ban,
  BellOff,
  Check,
  CheckCheck,
  Edit3,
  FileText,
  Flag,
  Forward,
  Image as ImageIcon,
  MessageSquarePlus,
  MoreVertical,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Send,
  Trash2,
  UserSearch,
  Users,
  X,
} from "lucide-react";
import {
  clearChatForMe,
  deleteMessageForEveryone,
  deleteMessageForMe,
  editMessage,
  markChatRead,
  observeChat,
  observeMessages,
  pinMessage,
  sendMessage,
  setTyping,
  toggleArchive,
  toggleMute,
  toggleReaction,
} from "../services/chatService";
import { createGroup } from "../services/socialService";
import {
  blockUser,
  findUserByExactUsername,
  observeMyProfile,
  submitReport,
} from "../services/userService";
import { compressImageFileToDataUri } from "../utils/imageUtils";
import { formatRelative, formatShort, toDate } from "../utils/timeFormatter";
import { EmptyState, ErrorBanner, SmartMedia, UserAvatar } from "./Common";
import { GroupDetailPane } from "./GroupDetailPane";

const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

export function ChatsView({
  db,
  me,
  chats,
  groups,
  allChatsForForward,
  selectedItem,
  onSelectItem,
  onGoDiscover,
  prefs,
  platformConfig,
  onToast,
}) {
  const [filter, setFilter] = useState("All"); // All | Unread | Groups | Archived
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateGroup, setShowCreateGroup] = useState(false);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chats.filter((c) => {
      const isArchived = (c.archivedBy || []).includes(me.userId);
      const unread = (c.unreadCounts || {})[me.userId] || 0;
      if (filter === "Archived" && !isArchived) return false;
      if (filter !== "Archived" && isArchived) return false;
      if (filter === "Unread" && unread <= 0) return false;
      if (filter === "Groups") return false;
      if (!q) return true;
      const otherUid = (c.memberUids || []).find((id) => id !== me.userId);
      const otherName = (c.memberNames?.[otherUid] || "").toLowerCase();
      return otherName.includes(q) || (c.lastMessageText || "").toLowerCase().includes(q);
    });
  }, [chats, filter, me.userId, searchQuery]);

  const filteredGroups = useMemo(() => {
    if (filter === "Unread" || filter === "Archived") return [];
    const q = searchQuery.trim().toLowerCase();
    return groups.filter((g) => {
      if (!q) return true;
      return (g.name || "").toLowerCase().includes(q) || (g.lastMessageText || "").toLowerCase().includes(q);
    });
  }, [groups, filter, searchQuery]);

  const hasSelection = Boolean(selectedItem?.id);

  return (
    <div className="split-pane">
      {/* Left List Pane */}
      <div className={`pane-list ${hasSelection ? "mobile-hidden" : ""}`}>
        <div style={{ padding: "12px 14px 8px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Messages</h2>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowCreateGroup(true)}
                title="Create new group"
              >
                <Users size={15} /> New Group
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={onGoDiscover}
                title="Find user by @username"
              >
                <UserSearch size={15} /> Find
              </button>
            </div>
          </div>

          <div style={{ position: "relative" }}>
            <Search
              size={16}
              style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }}
            />
            <input
              className="input"
              style={{ paddingLeft: 36 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats & groups..."
            />
          </div>

          <div className="chips-row">
            {["All", "Unread", "Groups", "Archived"].map((f) => (
              <button
                key={f}
                className={`chip ${filter === f ? "active" : ""}`}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="list-scroll">
          {filteredChats.length === 0 && filteredGroups.length === 0 ? (
            <EmptyState
              icon={MessageSquarePlus}
              title={filter === "Archived" ? "No archived chats" : "No conversations yet"}
              subtitle="Find a friend by their @username or start a new group chat."
              actionLabel="Find by @username"
              onAction={onGoDiscover}
            />
          ) : (
            <>
              {filteredChats.map((chat) => {
                const otherUid = (chat.memberUids || []).find((id) => id !== me.userId) || me.userId;
                const otherName = chat.memberNames?.[otherUid] || "User";
                const otherPhoto = chat.memberPhotos?.[otherUid] || "";
                const unread = (chat.unreadCounts || {})[me.userId] || 0;
                const muted = (chat.mutedBy || []).includes(me.userId);
                const otherTyping = (chat.typingUids || []).includes(otherUid);
                const active = selectedItem?.type === "chat" && selectedItem?.id === chat.id;

                return (
                  <div
                    key={chat.id}
                    className={`chat-row ${active ? "active" : ""}`}
                    onClick={() => onSelectItem({ type: "chat", id: chat.id, data: chat })}
                  >
                    <UserAvatar name={otherName} photoUrl={otherPhoto} size={46} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                        <span style={{ fontWeight: 700, fontSize: "0.95rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {otherName}
                        </span>
                        <span style={{ fontSize: "0.74rem", color: unread > 0 ? "var(--emerald)" : "var(--text-muted)" }}>
                          {formatShort(chat.lastMessageAt || chat.updatedAt)}
                        </span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginTop: 2 }}>
                        <span
                          style={{
                            fontSize: "0.83rem",
                            color: otherTyping ? "var(--emerald)" : "var(--text-muted)",
                            fontStyle: otherTyping ? "italic" : "normal",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {otherTyping
                            ? "typing..."
                            : chat.lastMessageText || "Tap to start chatting"}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          {muted && <BellOff size={14} color="var(--text-muted)" />}
                          {unread > 0 && <span className="badge">{unread}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredGroups.map((group) => {
                const active = selectedItem?.type === "group" && selectedItem?.id === group.id;
                return (
                  <div
                    key={group.id}
                    className={`chat-row ${active ? "active" : ""}`}
                    onClick={() => onSelectItem({ type: "group", id: group.id, data: group })}
                  >
                    <UserAvatar name={group.name} photoUrl={group.photoUrl} size={46} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                        <span style={{ fontWeight: 700, fontSize: "0.95rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {group.name}
                        </span>
                        <span className="chip" style={{ padding: "2px 8px", fontSize: "0.7rem" }}>
                          Group
                        </span>
                      </div>
                      <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: 2 }}>
                        {group.lastMessageSenderName ? `${group.lastMessageSenderName}: ` : ""}
                        {group.lastMessageText || `${group.memberCount || 1} members`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>

      {/* Right Detail Pane */}
      <div className={`pane-detail ${!hasSelection ? "mobile-hidden" : ""}`}>
        {!hasSelection ? (
          <div style={{ flex: 1, display: "grid", placeItems: "center", padding: 24 }}>
            <EmptyState
              icon={MessageSquarePlus}
              title="Hassan X Chat"
              subtitle="Select a conversation or group on the left, or discover users by @username."
              actionLabel="Discover People"
              onAction={onGoDiscover}
            />
          </div>
        ) : selectedItem.type === "group" ? (
          <GroupDetailPane
            db={db}
            me={me}
            initialGroup={selectedItem.data}
            prefs={prefs}
            onBack={() => onSelectItem(null)}
            onToast={onToast}
            onDeleted={() => onSelectItem(null)}
          />
        ) : (
          <ChatDetailPane
            db={db}
            me={me}
            initialChat={selectedItem.data}
            allChats={allChatsForForward || chats}
            prefs={prefs}
            maxMessageLength={platformConfig?.maxMessageLength || 2000}
            onBack={() => onSelectItem(null)}
            onToast={onToast}
          />
        )}
      </div>

      {showCreateGroup && (
        <CreateGroupModal
          db={db}
          me={me}
          onClose={() => setShowCreateGroup(false)}
          onCreated={(groupId) => {
            setShowCreateGroup(false);
            onToast?.("Group created!");
            onSelectItem({ type: "group", id: groupId, data: { id: groupId, name: "New Group", memberUids: [me.userId], adminUids: [me.userId] } });
          }}
        />
      )}
    </div>
  );
}

function ChatDetailPane({
  db,
  me,
  initialChat,
  allChats,
  prefs,
  maxMessageLength,
  onBack,
  onToast,
}) {
  const [chat, setChat] = useState(initialChat);
  const [otherUser, setOtherUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [msgLimit, setMsgLimit] = useState(80);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [activeMsgMenu, setActiveMsgMenu] = useState(null);
  const [forwardMsg, setForwardMsg] = useState(null);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showSearchInChat, setShowSearchInChat] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [showReportModal, setShowReportModal] = useState(null);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const imgInputRef = useRef(null);
  const docInputRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimerRef = useRef(null);

  const chatId = initialChat?.id;
  const otherUid = (chat?.memberUids || []).find((id) => id !== me.userId) || me.userId;

  useEffect(() => {
    setChat(initialChat);
    setMsgLimit(80);
    setReplyTo(null);
    setEditingMsg(null);
    setActiveMsgMenu(null);
  }, [initialChat]);

  useEffect(() => {
    if (!chatId) return undefined;
    const unsubChat = observeChat(db, chatId, (c) => {
      if (c) setChat(c);
    });
    const unsubMsgs = observeMessages(db, chatId, me.userId, msgLimit, setMessages, (err) =>
      setError(err?.message || "Failed to load messages.")
    );
    return () => {
      unsubChat();
      unsubMsgs();
    };
  }, [db, chatId, me.userId, msgLimit]);

  useEffect(() => {
    if (!otherUid || otherUid === me.userId) return undefined;
    return observeMyProfile(db, otherUid, setOtherUser);
  }, [db, otherUid, me.userId]);

  useEffect(() => {
    if (chat?.id && messages.length >= 0) {
      markChatRead(db, me.userId, chat, messages).catch(() => {});
    }
  }, [db, me.userId, chat, messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (chat?.id) setTyping(db, me.userId, chat, false);
    };
  }, [db, me.userId, chat]);

  const displayedMessages = useMemo(() => {
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => (m.text || "").toLowerCase().includes(q));
  }, [messages, chatSearchQuery]);

  const handleTypingChange = (val) => {
    setText(val);
    if (!chat?.id) return;
    setTyping(db, me.userId, chat, val.trim().length > 0);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      setTyping(db, me.userId, chat, false);
    }, 2200);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      if (editingMsg) {
        await editMessage(db, me.userId, chat.id, editingMsg, text);
        setEditingMsg(null);
        setText("");
      } else {
        await sendMessage(db, {
          chat,
          uid: me.userId,
          senderName: me.displayName,
          type: "text",
          text,
          replyTo,
          maxMessageLength,
        });
        setText("");
        setReplyTo(null);
      }
    } catch (err) {
      setError(err?.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleImagePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setSending(true);
    setError("");
    try {
      const dataUri = await compressImageFileToDataUri(file);
      await sendMessage(db, {
        chat,
        uid: me.userId,
        senderName: me.displayName,
        type: "image",
        text: text.trim(),
        mediaUrl: dataUri,
        replyTo,
        maxMessageLength,
      });
      setText("");
      setReplyTo(null);
    } catch (err) {
      setError(err?.message || "Failed to send image.");
    } finally {
      setSending(false);
    }
  };

  const handleDocPicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setSending(true);
    setError("");
    try {
      await sendMessage(db, {
        chat,
        uid: me.userId,
        senderName: me.displayName,
        type: "document",
        text: text.trim() || `Shared file: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`,
        fileName: file.name,
        replyTo,
        maxMessageLength,
      });
      setText("");
      setReplyTo(null);
      onToast?.(`Attached "${file.name}"`);
    } catch (err) {
      setError(err?.message || "Failed to attach document.");
    } finally {
      setSending(false);
    }
  };

  if (!chat) return null;

  const otherName = otherUser?.displayName || chat.memberNames?.[otherUid] || "User";
  const otherPhoto = otherUser?.photoUrl || chat.memberPhotos?.[otherUid] || "";
  const otherTyping = (chat.typingUids || []).includes(otherUid);
  const isMuted = (chat.mutedBy || []).includes(me.userId);
  const isArchived = (chat.archivedBy || []).includes(me.userId);

  const statusText = otherTyping
    ? "typing..."
    : otherUser?.online
    ? "Online"
    : otherUser?.showLastSeen !== false && otherUser?.lastSeenAt
    ? `Last seen ${formatRelative(otherUser.lastSeenAt)}`
    : otherUser?.username
    ? `@${otherUser.username}`
    : "";

  const pinnedMsgObj = messages.find((m) => m.id === chat.pinnedMessageId);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, position: "relative" }}>
      {/* Header */}
      <div className="topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          {onBack && (
            <button className="icon-btn" onClick={onBack} aria-label="Back to chats">
              <ArrowLeft size={20} />
            </button>
          )}
          <UserAvatar name={otherName} photoUrl={otherPhoto} size={42} online={Boolean(otherUser?.online)} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {otherName}
            </div>
            <div style={{ fontSize: "0.78rem", color: otherTyping || otherUser?.online ? "var(--emerald)" : "var(--text-muted)" }}>
              {statusText}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4, position: "relative" }}>
          <button
            className="icon-btn"
            onClick={() => setShowSearchInChat((s) => !s)}
            title="Search in conversation"
          >
            <Search size={19} />
          </button>
          <button
            className="icon-btn"
            onClick={() => setShowHeaderMenu((s) => !s)}
            title="Chat options"
          >
            <MoreVertical size={19} />
          </button>

          {showHeaderMenu && (
            <div
              className="card"
              style={{
                position: "absolute",
                top: 46,
                right: 0,
                width: 220,
                padding: 6,
                zIndex: 50,
                display: "flex",
                flexDirection: "column",
                gap: 2,
                boxShadow: "var(--shadow)",
              }}
            >
              <button
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: "flex-start" }}
                onClick={async () => {
                  await toggleMute(db, me.userId, chat);
                  onToast?.(isMuted ? "Chat unmuted" : "Chat muted");
                  setShowHeaderMenu(false);
                }}
              >
                <BellOff size={15} /> {isMuted ? "Unmute Notifications" : "Mute Notifications"}
              </button>
              <button
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: "flex-start" }}
                onClick={async () => {
                  await toggleArchive(db, me.userId, chat);
                  onToast?.(isArchived ? "Chat unarchived" : "Chat archived");
                  setShowHeaderMenu(false);
                }}
              >
                <Archive size={15} /> {isArchived ? "Unarchive Chat" : "Archive Chat"}
              </button>
              <button
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: "flex-start" }}
                onClick={async () => {
                  if (window.confirm("Clear all messages in this chat for yourself?")) {
                    await clearChatForMe(db, me.userId, chat.id, messages);
                    onToast?.("Chat cleared for you.");
                  }
                  setShowHeaderMenu(false);
                }}
              >
                <Trash2 size={15} /> Clear Chat for Me
              </button>
              {otherUser && (
                <button
                  className="btn btn-danger-outline btn-sm"
                  style={{ justifyContent: "flex-start" }}
                  onClick={async () => {
                    await blockUser(db, me.userId, otherUser);
                    onToast?.(`Blocked @${otherUser.username}`);
                    setShowHeaderMenu(false);
                  }}
                >
                  <Ban size={15} /> Block User
                </button>
              )}
              <button
                className="btn btn-danger-outline btn-sm"
                style={{ justifyContent: "flex-start" }}
                onClick={() => {
                  setShowReportModal({ targetId: otherUid, targetType: "user" });
                  setShowHeaderMenu(false);
                }}
              >
                <Flag size={15} /> Report User
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Search */}
      {showSearchInChat && (
        <div style={{ padding: "8px 14px", background: "var(--surface)", borderBottom: "1px solid var(--outline)", display: "flex", gap: 8 }}>
          <input
            className="input"
            value={chatSearchQuery}
            onChange={(e) => setChatSearchQuery(e.target.value)}
            placeholder="Search messages in this chat..."
          />
          <button
            className="icon-btn"
            onClick={() => {
              setChatSearchQuery("");
              setShowSearchInChat(false);
            }}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Pinned Banner */}
      {chat.pinnedMessageText && (
        <div
          style={{
            background: "var(--emerald-container)",
            color: "var(--on-emerald-container)",
            padding: "8px 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            fontSize: "0.84rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <Pin size={15} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              <strong>Pinned:</strong> {chat.pinnedMessageText}
            </span>
          </div>
          {pinnedMsgObj && (
            <button
              className="icon-btn"
              onClick={() => pinMessage(db, chat.id, pinnedMsgObj)}
              title="Unpin message"
            >
              <PinOff size={15} />
            </button>
          )}
        </div>
      )}

      {error && (
        <div style={{ padding: "8px 12px 0" }}>
          <ErrorBanner message={error} onDismiss={() => setError("")} />
        </div>
      )}

      {/* Messages List */}
      <div className="messages-scroll">
        {messages.length >= msgLimit && (
          <div style={{ textAlign: "center", marginBottom: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => setMsgLimit((n) => n + 80)}>
              Load older messages
            </button>
          </div>
        )}

        {displayedMessages.length === 0 ? (
          <EmptyState
            icon={MessageSquarePlus}
            title={chatSearchQuery ? "No matching messages" : `Say hello to ${otherName}`}
            subtitle={chatSearchQuery ? "Try a different keyword." : "Messages are synced in real time via Cloud Firestore."}
          />
        ) : (
          displayedMessages.map((msg) => {
            const mine = msg.senderId === me.userId;
            const isReadByOther = (msg.readByUids || []).includes(otherUid);
            const reactionCounts = Object.values(msg.reactions || {}).reduce((acc, emoji) => {
              acc[emoji] = (acc[emoji] || 0) + 1;
              return acc;
            }, {});
            const createdMs = toDate(msg.createdAt)?.getTime() || Date.now();
            const canDeleteForEveryone = mine && !msg.deletedForEveryone && Date.now() - createdMs <= 15 * 60 * 1000;

            return (
              <div key={msg.id} className={`bubble-wrap ${mine ? "mine" : "other"}`}>
                <div
                  className="bubble"
                  onClick={() => setActiveMsgMenu(activeMsgMenu?.id === msg.id ? null : msg)}
                >
                  {msg.forwarded && (
                    <div style={{ fontSize: "0.72rem", fontStyle: "italic", opacity: 0.75, marginBottom: 3 }}>
                      ↪ Forwarded
                    </div>
                  )}
                  {msg.replyToText && (
                    <div
                      style={{
                        borderLeft: "3px solid var(--emerald)",
                        paddingLeft: 8,
                        marginBottom: 6,
                        fontSize: "0.78rem",
                        opacity: 0.85,
                      }}
                    >
                      <div style={{ fontWeight: 700 }}>{msg.replyToSender || "Reply"}</div>
                      <div>{msg.replyToText}</div>
                    </div>
                  )}
                  {!msg.deletedForEveryone && msg.type === "image" && msg.mediaUrl && (
                    <SmartMedia
                      src={msg.mediaUrl}
                      alt="Chat photo"
                      style={{ maxHeight: 280, marginBottom: msg.text ? 6 : 0 }}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setLightboxSrc(msg.mediaUrl);
                      }}
                    />
                  )}
                  {!msg.deletedForEveryone && msg.type === "document" && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "6px 10px",
                        borderRadius: 10,
                        background: "rgba(0,0,0,0.08)",
                        marginBottom: 4,
                        fontSize: "0.84rem",
                        fontWeight: 600,
                      }}
                    >
                      <FileText size={16} />
                      <span>{msg.fileName || "Document"}</span>
                    </div>
                  )}
                  {msg.text && (
                    <div
                      style={{
                        whiteSpace: "pre-wrap",
                        fontSize: "0.93rem",
                        fontStyle: msg.deletedForEveryone ? "italic" : "normal",
                        opacity: msg.deletedForEveryone ? 0.72 : 1,
                      }}
                    >
                      {msg.text}
                    </div>
                  )}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      gap: 4,
                      fontSize: "0.68rem",
                      opacity: 0.75,
                      marginTop: 4,
                    }}
                  >
                    {msg.pinned && <Pin size={11} />}
                    {msg.edited && !msg.deletedForEveryone && <span>edited ·</span>}
                    <span>{formatShort(msg.createdAt)}</span>
                    {mine &&
                      (isReadByOther ? (
                        <CheckCheck size={14} color="var(--read-blue)" />
                      ) : (
                        <Check size={14} />
                      ))}
                  </div>
                </div>

                {Object.keys(reactionCounts).length > 0 && (
                  <div style={{ display: "flex", gap: 4, marginTop: 3 }}>
                    {Object.entries(reactionCounts).map(([emoji, count]) => (
                      <button
                        key={emoji}
                        className="chip"
                        style={{ padding: "2px 7px", fontSize: "0.75rem" }}
                        onClick={() => toggleReaction(db, me.userId, chat.id, msg, emoji)}
                      >
                        {emoji} {count}
                      </button>
                    ))}
                  </div>
                )}

                {activeMsgMenu?.id === msg.id && (
                  <div
                    className="card"
                    style={{
                      padding: 8,
                      marginTop: 4,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      flexWrap: "wrap",
                      maxWidth: "100%",
                    }}
                  >
                    {!msg.deletedForEveryone &&
                      QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          className="icon-btn"
                          style={{ minWidth: 32, minHeight: 32, fontSize: "1rem" }}
                          onClick={() => {
                            toggleReaction(db, me.userId, chat.id, msg, em);
                            setActiveMsgMenu(null);
                          }}
                        >
                          {em}
                        </button>
                      ))}
                    {!msg.deletedForEveryone && (
                      <>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setReplyTo(msg);
                            setActiveMsgMenu(null);
                          }}
                        >
                          <Reply size={14} /> Reply
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setForwardMsg(msg);
                            setActiveMsgMenu(null);
                          }}
                        >
                          <Forward size={14} /> Forward
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            await pinMessage(db, chat.id, msg);
                            setActiveMsgMenu(null);
                          }}
                        >
                          <Pin size={14} /> {msg.pinned ? "Unpin" : "Pin"}
                        </button>
                      </>
                    )}
                    {mine && msg.type === "text" && !msg.deletedForEveryone && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setEditingMsg(msg);
                          setText(msg.text || "");
                          setActiveMsgMenu(null);
                        }}
                      >
                        <Edit3 size={14} /> Edit
                      </button>
                    )}
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={async () => {
                        await deleteMessageForMe(db, me.userId, chat.id, msg);
                        setActiveMsgMenu(null);
                      }}
                    >
                      <Trash2 size={14} /> Delete for Me
                    </button>
                    {canDeleteForEveryone && (
                      <button
                        className="btn btn-danger-outline btn-sm"
                        onClick={async () => {
                          try {
                            await deleteMessageForEveryone(db, me.userId, chat.id, msg);
                          } catch (err) {
                            setError(err?.message || "Failed to delete.");
                          }
                          setActiveMsgMenu(null);
                        }}
                      >
                        <Trash2 size={14} /> Delete for Everyone
                      </button>
                    )}
                    {!mine && (
                      <button
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => {
                          setShowReportModal({ targetId: `${chat.id}/${msg.id}`, targetType: "message" });
                          setActiveMsgMenu(null);
                        }}
                      >
                        <Flag size={14} /> Report
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Reply or Editing Banner */}
      {(replyTo || editingMsg) && (
        <div
          style={{
            background: "var(--surface)",
            borderTop: "1px solid var(--outline)",
            padding: "8px 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ borderLeft: "3px solid var(--emerald)", paddingLeft: 10, minWidth: 0 }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--emerald)" }}>
              {editingMsg ? "Editing message" : `Replying to ${replyTo.senderName}`}
            </div>
            <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {(editingMsg || replyTo)?.text || "Media"}
            </div>
          </div>
          <button
            className="icon-btn"
            onClick={() => {
              setReplyTo(null);
              setEditingMsg(null);
              if (editingMsg) setText("");
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Composer */}
      <form className="composer-bar" onSubmit={handleSubmit}>
        <input ref={imgInputRef} type="file" accept="image/*" hidden onChange={handleImagePicked} />
        <input ref={docInputRef} type="file" hidden onChange={handleDocPicked} />
        {!editingMsg && (
          <>
            <button
              type="button"
              className="icon-btn"
              onClick={() => imgInputRef.current?.click()}
              title="Send compressed photo"
              disabled={sending}
            >
              <ImageIcon size={20} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => docInputRef.current?.click()}
              title="Attach document"
              disabled={sending}
            >
              <FileText size={20} />
            </button>
          </>
        )}
        <input
          className="input"
          value={text}
          onChange={(e) => handleTypingChange(e.target.value)}
          onKeyDown={(e) => {
            if (prefs?.enterToSend && e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder={editingMsg ? "Update message..." : `Message ${otherName}...`}
        />
        <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()}>
          <Send size={18} />
        </button>
      </form>

      {/* Forward Modal */}
      {forwardMsg && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Forward Message To</h3>
              <button className="icon-btn" onClick={() => setForwardMsg(null)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {allChats.filter((c) => c.id !== chat.id).length === 0 ? (
                <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
                  No other chats available to forward to.
                </p>
              ) : (
                allChats
                  .filter((c) => c.id !== chat.id)
                  .map((targetChat) => {
                    const tOtherUid = (targetChat.memberUids || []).find((id) => id !== me.userId);
                    const tName = targetChat.memberNames?.[tOtherUid] || "Chat";
                    return (
                      <button
                        key={targetChat.id}
                        className="btn btn-secondary"
                        style={{ justifyContent: "flex-start" }}
                        onClick={async () => {
                          await sendMessage(db, {
                            chat: targetChat,
                            uid: me.userId,
                            senderName: me.displayName,
                            type: forwardMsg.type || "text",
                            text: forwardMsg.text || "",
                            mediaUrl: forwardMsg.mediaUrl || null,
                            fileName: forwardMsg.fileName || null,
                            forwarded: true,
                            maxMessageLength,
                          });
                          onToast?.(`Forwarded to ${tName}`);
                          setForwardMsg(null);
                        }}
                      >
                        <Forward size={15} /> {tName}
                      </button>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}

      {showReportModal && (
        <ReportModal
          onClose={() => setShowReportModal(null)}
          onSubmit={async ({ reason, details }) => {
            await submitReport(db, me.userId, {
              targetId: showReportModal.targetId,
              targetType: showReportModal.targetType,
              reason,
              details,
            });
            onToast?.("Report submitted for admin review.");
            setShowReportModal(null);
          }}
        />
      )}

      {lightboxSrc && (
        <div className="modal-backdrop" onClick={() => setLightboxSrc(null)}>
          <img
            src={lightboxSrc}
            alt="Full preview"
            style={{ maxWidth: "92vw", maxHeight: "88vh", borderRadius: 16 }}
          />
        </div>
      )}
    </div>
  );
}

function CreateGroupModal({ db, me, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [usernamesText, setUsernamesText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleCreate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const handles = usernamesText
        .split(",")
        .map((s) => s.trim().replace(/^@/, "").toLowerCase())
        .filter(Boolean);
      const memberUids = [];
      for (const h of handles) {
        const u = await findUserByExactUsername(db, h);
        if (!u) throw new Error(`User @${h} was not found.`);
        memberUids.push(u.userId);
      }
      const id = await createGroup(db, me, {
        name,
        description,
        initialMemberUids: memberUids,
      });
      onCreated(id);
    } catch (err) {
      setError(err?.message || "Failed to create group.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Create New Group</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}
        <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Group Name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Description (optional)
            <textarea className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Add Members by @username (comma-separated, optional)
            <input
              className="input"
              value={usernamesText}
              onChange={(e) => setUsernamesText(e.target.value)}
              placeholder="alice_12, bob_dev"
            />
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
              <Plus size={15} /> {loading ? "Creating..." : "Create Group"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ReportModal({ onClose, onSubmit }) {
  const [reason, setReason] = useState("Spam or harassment");
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit({ reason, details });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Report Content</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Reason
            <select className="select" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="Spam or harassment">Spam or harassment</option>
              <option value="Abusive or harmful behavior">Abusive or harmful behavior</option>
              <option value="Impersonation or scam">Impersonation or scam</option>
              <option value="Inappropriate media">Inappropriate media</option>
            </select>
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Additional Details
            <textarea
              className="textarea"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Explain what happened..."
            />
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-danger btn-sm" disabled={saving}>
              <Flag size={14} /> {saving ? "Submitting..." : "Submit Report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
