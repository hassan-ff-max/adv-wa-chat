import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  FileText,
  Image as ImageIcon,
  LogOut,
  Reply,
  Send,
  Settings,
  Smile,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  addGroupMemberByUsername,
  deleteGroup,
  observeGroup,
  observeGroupMessages,
  removeOrLeaveGroup,
  sendGroupMessage,
  toggleGroupReaction,
  updateGroupSettings,
} from "../services/socialService";
import { getUserProfile } from "../services/userService";
import { compressImageFileToDataUri } from "../utils/imageUtils";
import { formatShort } from "../utils/timeFormatter";
import { EmptyState, ErrorBanner, SmartMedia, UserAvatar } from "./Common";

const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

export function GroupDetailPane({
  db,
  me,
  initialGroup,
  prefs,
  onBack,
  onToast,
  onDeleted,
}) {
  const [group, setGroup] = useState(initialGroup);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [activeMsgMenu, setActiveMsgMenu] = useState(null);
  const [showAddMember, setShowAddMember] = useState(false);
  const [memberUsername, setMemberUsername] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [memberProfiles, setMemberProfiles] = useState({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [lightboxSrc, setLightboxSrc] = useState(null);

  const imgInputRef = useRef(null);
  const docInputRef = useRef(null);
  const bottomRef = useRef(null);

  const groupId = initialGroup?.id;
  const isAdmin = (group?.adminUids || []).includes(me.userId);
  const isOwner = group?.ownerId === me.userId;
  const canSend = !group?.onlyAdminsCanMessage || isAdmin;

  useEffect(() => {
    if (!groupId) return undefined;
    const unsubGroup = observeGroup(db, groupId, (g) => {
      if (!g) {
        onDeleted?.();
      } else {
        setGroup(g);
      }
    });
    const unsubMsgs = observeGroupMessages(db, groupId, me.userId, setMessages, (err) =>
      setError(err?.message || "Failed to load group messages.")
    );
    return () => {
      unsubGroup();
      unsubMsgs();
    };
  }, [db, groupId, me.userId, onDeleted]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    if (!showSettings || !group?.memberUids?.length) return;
    let cancelled = false;
    (async () => {
      const entries = {};
      for (const uid of group.memberUids.slice(0, 50)) {
        const p = await getUserProfile(db, uid);
        if (p) entries[uid] = p;
      }
      if (!cancelled) setMemberProfiles(entries);
    })();
    return () => {
      cancelled = true;
    };
  }, [showSettings, db, group?.memberUids]);

  const handleSendText = async (e) => {
    e?.preventDefault();
    if (!text.trim() || sending || !canSend) return;
    setSending(true);
    setError("");
    try {
      await sendGroupMessage(db, {
        group,
        uid: me.userId,
        senderName: me.displayName,
        type: "text",
        text,
        replyTo,
      });
      setText("");
      setReplyTo(null);
    } catch (err) {
      setError(err?.message || "Could not send message.");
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
      await sendGroupMessage(db, {
        group,
        uid: me.userId,
        senderName: me.displayName,
        type: "image",
        text: text.trim(),
        mediaUrl: dataUri,
        replyTo,
      });
      setText("");
      setReplyTo(null);
    } catch (err) {
      setError(err?.message || "Failed to upload photo.");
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
      await sendGroupMessage(db, {
        group,
        uid: me.userId,
        senderName: me.displayName,
        type: "document",
        text: text.trim() || `Shared file: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`,
        fileName: file.name,
        replyTo,
      });
      setText("");
      setReplyTo(null);
      onToast?.(`Shared document "${file.name}"`);
    } catch (err) {
      setError(err?.message || "Failed to share document.");
    } finally {
      setSending(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    try {
      await addGroupMemberByUsername(db, me.userId, group, memberUsername);
      onToast?.(`Added @${memberUsername.replace(/^@/, "").toLowerCase()} to group.`);
      setMemberUsername("");
      setShowAddMember(false);
    } catch (err) {
      setError(err?.message || "Could not add member.");
    }
  };

  const handleLeave = async () => {
    try {
      await removeOrLeaveGroup(db, me.userId, group, me.userId);
      onToast?.(`Left ${group.name}`);
      onDeleted?.();
    } catch (err) {
      setError(err?.message || "Could not leave group.");
    }
  };

  const handleDeleteGroup = async () => {
    if (!window.confirm(`Permanently delete group "${group.name}"?`)) return;
    try {
      await deleteGroup(db, me.userId, group);
      onToast?.("Group deleted.");
      onDeleted?.();
    } catch (err) {
      setError(err?.message || "Could not delete group.");
    }
  };

  if (!group) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      {/* Header */}
      <div className="topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          {onBack && (
            <button className="icon-btn" onClick={onBack} aria-label="Back to chats">
              <ArrowLeft size={20} />
            </button>
          )}
          <UserAvatar name={group.name} photoUrl={group.photoUrl} size={42} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {group.name}
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              {group.memberCount || group.memberUids?.length || 1} members
              {group.onlyAdminsCanMessage ? " · Admins only" : ""}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {isAdmin && (
            <button
              className="icon-btn"
              onClick={() => setShowAddMember(true)}
              title="Add member by @username"
              aria-label="Add member"
            >
              <UserPlus size={19} />
            </button>
          )}
          <button
            className="icon-btn"
            onClick={() => setShowSettings(true)}
            title="Group info & settings"
            aria-label="Group settings"
          >
            <Settings size={19} />
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: "8px 12px 0" }}>
          <ErrorBanner message={error} onDismiss={() => setError("")} />
        </div>
      )}

      {/* Messages */}
      <div className="messages-scroll">
        {messages.length === 0 ? (
          <EmptyState
            icon={Users}
            title={`Welcome to ${group.name}`}
            subtitle={group.description || "Send a message to start the group conversation."}
          />
        ) : (
          messages.map((msg) => {
            const mine = msg.senderId === me.userId;
            const reactionCounts = Object.values(msg.reactions || {}).reduce((acc, emoji) => {
              acc[emoji] = (acc[emoji] || 0) + 1;
              return acc;
            }, {});
            return (
              <div key={msg.id} className={`bubble-wrap ${mine ? "mine" : "other"}`}>
                <div
                  className="bubble"
                  onClick={() => setActiveMsgMenu(activeMsgMenu?.id === msg.id ? null : msg)}
                >
                  {!mine && (
                    <div style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--emerald)", marginBottom: 3 }}>
                      {msg.senderName}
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
                      {msg.replyToText}
                    </div>
                  )}
                  {msg.type === "image" && msg.mediaUrl && (
                    <SmartMedia
                      src={msg.mediaUrl}
                      alt="Group photo"
                      style={{ maxHeight: 260, marginBottom: msg.text ? 6 : 0 }}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setLightboxSrc(msg.mediaUrl);
                      }}
                    />
                  )}
                  {msg.type === "document" && (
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
                  {msg.text && <div style={{ whiteSpace: "pre-wrap", fontSize: "0.93rem" }}>{msg.text}</div>}
                  <div style={{ fontSize: "0.68rem", opacity: 0.72, textAlign: "right", marginTop: 4 }}>
                    {formatShort(msg.createdAt)}
                  </div>
                </div>

                {Object.keys(reactionCounts).length > 0 && (
                  <div style={{ display: "flex", gap: 4, marginTop: 3 }}>
                    {Object.entries(reactionCounts).map(([emoji, count]) => (
                      <button
                        key={emoji}
                        className="chip"
                        style={{ padding: "2px 7px", fontSize: "0.75rem" }}
                        onClick={() => toggleGroupReaction(db, me.userId, group.id, msg, emoji)}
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
                    }}
                  >
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        className="icon-btn"
                        style={{ minWidth: 32, minHeight: 32, fontSize: "1rem" }}
                        onClick={() => {
                          toggleGroupReaction(db, me.userId, group.id, msg, em);
                          setActiveMsgMenu(null);
                        }}
                      >
                        {em}
                      </button>
                    ))}
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setReplyTo(msg);
                        setActiveMsgMenu(null);
                      }}
                    >
                      <Reply size={14} /> Reply
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Reply Preview */}
      {replyTo && (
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
              Replying to {replyTo.senderName}
            </div>
            <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {replyTo.text || "Media"}
            </div>
          </div>
          <button className="icon-btn" onClick={() => setReplyTo(null)}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Composer */}
      {canSend ? (
        <form className="composer-bar" onSubmit={handleSendText}>
          <input ref={imgInputRef} type="file" accept="image/*" hidden onChange={handleImagePicked} />
          <input ref={docInputRef} type="file" hidden onChange={handleDocPicked} />
          <button
            type="button"
            className="icon-btn"
            onClick={() => imgInputRef.current?.click()}
            title="Send photo"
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
          <input
            className="input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (prefs?.enterToSend && e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSendText();
              }
            }}
            placeholder={`Message ${group.name}...`}
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !text.trim()}>
            <Send size={18} />
          </button>
        </form>
      ) : (
        <div
          style={{
            background: "var(--surface)",
            borderTop: "1px solid var(--outline)",
            padding: 14,
            textAlign: "center",
            fontSize: "0.86rem",
            color: "var(--text-muted)",
          }}
        >
          Only group admins can send messages in this group.
        </div>
      )}

      {/* Add Member Modal */}
      {showAddMember && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Add Member by @username</h3>
              <button className="icon-btn" onClick={() => setShowAddMember(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddMember} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
              <input
                className="input"
                value={memberUsername}
                onChange={(e) => setMemberUsername(e.target.value)}
                placeholder="@username"
                required
              />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAddMember(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Add Member
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Group Settings Modal */}
      {showSettings && (
        <GroupSettingsModal
          group={group}
          isAdmin={isAdmin}
          isOwner={isOwner}
          meUid={me.userId}
          memberProfiles={memberProfiles}
          onClose={() => setShowSettings(false)}
          onSave={async (updates) => {
            await updateGroupSettings(db, me.userId, group, updates);
            onToast?.("Group settings updated.");
            setShowSettings(false);
          }}
          onRemoveMember={async (uid) => {
            await removeOrLeaveGroup(db, me.userId, group, uid);
            onToast?.("Member removed.");
          }}
          onLeave={handleLeave}
          onDeleteGroup={handleDeleteGroup}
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

function GroupSettingsModal({
  group,
  isAdmin,
  isOwner,
  meUid,
  memberProfiles,
  onClose,
  onSave,
  onRemoveMember,
  onLeave,
  onDeleteGroup,
}) {
  const [name, setName] = useState(group.name || "");
  const [description, setDescription] = useState(group.description || "");
  const [onlyAdminsCanMessage, setOnlyAdminsCanMessage] = useState(Boolean(group.onlyAdminsCanMessage));
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ name, description, onlyAdminsCanMessage });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Group Info & Settings</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Group Name
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!isAdmin}
              required
            />
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Description
            <textarea
              className="textarea"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!isAdmin}
            />
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem", cursor: isAdmin ? "pointer" : "default" }}>
            <input
              type="checkbox"
              checked={onlyAdminsCanMessage}
              onChange={(e) => setOnlyAdminsCanMessage(e.target.checked)}
              disabled={!isAdmin}
            />
            Only group admins can send messages
          </label>

          {isAdmin && (
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? "Saving..." : "Save Group Settings"}
            </button>
          )}
        </form>

        <hr style={{ border: "none", borderTop: "1px solid var(--outline)", margin: "16px 0" }} />

        <div style={{ fontWeight: 700, fontSize: "0.9rem", marginBottom: 8 }}>
          Members ({group.memberUids?.length || 0})
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 220, overflowY: "auto" }}>
          {(group.memberUids || []).map((uid) => {
            const p = memberProfiles[uid];
            const memberIsAdmin = (group.adminUids || []).includes(uid);
            const memberIsOwner = group.ownerId === uid;
            return (
              <div
                key={uid}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "6px 8px",
                  borderRadius: 12,
                  background: "var(--surface-variant)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <UserAvatar name={p?.displayName || uid} photoUrl={p?.photoUrl} size={34} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: "0.86rem", fontWeight: 600 }}>
                      {p?.displayName || uid.slice(0, 12)} {uid === meUid ? "(You)" : ""}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                      {p?.username ? `@${p.username}` : uid}
                      {memberIsOwner ? " · Owner" : memberIsAdmin ? " · Admin" : ""}
                    </div>
                  </div>
                </div>
                {isAdmin && uid !== meUid && !memberIsOwner && (
                  <button
                    className="icon-btn"
                    title="Remove member"
                    onClick={() => onRemoveMember(uid)}
                    style={{ color: "var(--danger)" }}
                  >
                    <UserMinus size={16} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 16 }}>
          {!isOwner ? (
            <button className="btn btn-danger-outline btn-sm" onClick={onLeave}>
              <LogOut size={15} /> Leave Group
            </button>
          ) : (
            <button className="btn btn-danger btn-sm" onClick={onDeleteGroup}>
              <Trash2 size={15} /> Delete Group
            </button>
          )}
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
