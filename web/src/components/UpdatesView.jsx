import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Eye,
  EyeOff,
  Image as ImageIcon,
  MessageCircle,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { openOrCreateChat, sendMessage } from "../services/chatService";
import {
  deleteStatus,
  muteStatus,
  observeStatusViews,
  postStatus,
  reactToStatus,
  recordStatusView,
} from "../services/socialService";
import { getUserProfile } from "../services/userService";
import { compressImageFileToDataUri } from "../utils/imageUtils";
import { formatRelative } from "../utils/timeFormatter";
import { EmptyState, ErrorBanner, SmartMedia, UserAvatar } from "./Common";

const COLOR_SWATCHES = ["#0B3D2E", "#128C7E", "#1D4ED8", "#7C3AED", "#BE185D", "#B45309"];
const STATUS_EMOJIS = ["❤️", "🔥", "👏", "😂", "😮"];

export function UpdatesView({
  db,
  me,
  statuses,
  platformConfig,
  onOpenChat,
  onToast,
}) {
  const [showTextComposer, setShowTextComposer] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [bgHex, setBgHex] = useState(COLOR_SWATCHES[0]);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  const [viewerStatus, setViewerStatus] = useState(null);
  const photoInputRef = useRef(null);

  const allowStatuses = platformConfig?.allowStatusUpdates !== false;
  const myStatuses = statuses.filter((s) => s.userId === me.userId);
  const otherStatuses = statuses.filter((s) => s.userId !== me.userId);

  const handlePostText = async (e) => {
    e.preventDefault();
    if (!statusText.trim() || posting) return;
    setPosting(true);
    setError("");
    try {
      await postStatus(db, me, {
        type: "text",
        text: statusText,
        backgroundColorHex: bgHex,
      });
      setStatusText("");
      setShowTextComposer(false);
      onToast?.("Status posted for 24 hours!");
    } catch (err) {
      setError(err?.message || "Failed to post status.");
    } finally {
      setPosting(false);
    }
  };

  const handlePhotoPicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPosting(true);
    setError("");
    try {
      const dataUri = await compressImageFileToDataUri(file);
      await postStatus(db, me, {
        type: "image",
        text: "",
        mediaUrl: dataUri,
      });
      onToast?.("Photo status posted for 24 hours!");
    } catch (err) {
      setError(err?.message || "Failed to post photo status.");
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="page-container">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ margin: 0 }}>Updates (24h Statuses)</h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "var(--text-muted)" }}>
            Share moments that automatically expire after 24 hours.
          </p>
        </div>

        {allowStatuses && (
          <div style={{ display: "flex", gap: 8 }}>
            <input ref={photoInputRef} type="file" accept="image/*" hidden onChange={handlePhotoPicked} />
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => photoInputRef.current?.click()}
              disabled={posting}
            >
              <Camera size={16} /> Photo Status
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => setShowTextComposer(true)}
              disabled={posting}
            >
              <Pencil size={16} /> Text Status
            </button>
          </div>
        )}
      </div>

      {!allowStatuses && (
        <div className="card-subtle" style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
          Status updates are currently disabled by platform administrators.
        </div>
      )}

      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      {/* My Status Card */}
      <div
        className="card"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          cursor: myStatuses.length > 0 ? "pointer" : "default",
        }}
        onClick={() => {
          if (myStatuses.length > 0) setViewerStatus(myStatuses[0]);
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <UserAvatar
            name={me.displayName}
            photoUrl={me.photoUrl}
            size={52}
            ringColor={myStatuses.length > 0 ? "var(--emerald)" : null}
          />
          <div>
            <div style={{ fontWeight: 700 }}>My Status</div>
            <div style={{ fontSize: "0.83rem", color: "var(--text-muted)" }}>
              {myStatuses.length > 0
                ? `${myStatuses.length} active update(s) · Latest ${formatRelative(myStatuses[0].createdAt)}`
                : "Tap Text Status or Photo Status to add an update"}
            </div>
          </div>
        </div>
        {myStatuses.length > 0 && (
          <span className="chip active">
            <Eye size={14} style={{ marginRight: 4, verticalAlign: "text-bottom" }} />
            {myStatuses[0].viewCount || 0} views
          </span>
        )}
      </div>

      {/* My Updates List */}
      {myStatuses.length > 0 && (
        <div>
          <h3 style={{ margin: "6px 0 10px", fontSize: "0.94rem", color: "var(--text-muted)" }}>
            My Updates
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: 10 }}>
            {myStatuses.map((s) => (
              <div
                key={s.id}
                className="card"
                style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 12 }}
                onClick={() => setViewerStatus(s)}
              >
                {s.type === "image" && s.mediaUrl ? (
                  <img
                    src={s.mediaUrl}
                    alt="Status preview"
                    style={{ width: 52, height: 52, borderRadius: 12, objectFit: "cover", flexShrink: 0 }}
                  />
                ) : (
                  <div
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 12,
                      background: s.backgroundColorHex || "#0B3D2E",
                      color: "#fff",
                      display: "grid",
                      placeItems: "center",
                      fontSize: "0.7rem",
                      padding: 4,
                      textAlign: "center",
                      overflow: "hidden",
                      flexShrink: 0,
                    }}
                  >
                    {(s.text || "").slice(0, 24)}
                  </div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: "0.9rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {s.text || "Photo update"}
                  </div>
                  <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                    {formatRelative(s.createdAt)} · {s.viewCount || 0} views
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Updates */}
      <div>
        <h3 style={{ margin: "6px 0 10px", fontSize: "0.94rem", color: "var(--text-muted)" }}>
          Recent Updates
        </h3>
        {otherStatuses.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No recent status updates"
            subtitle="When your contacts post 24-hour status updates, they will appear here."
          />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
            {otherStatuses.map((s) => (
              <div
                key={s.id}
                className="card"
                style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 12 }}
                onClick={() => setViewerStatus(s)}
              >
                <UserAvatar
                  name={s.displayName}
                  photoUrl={s.userPhotoUrl}
                  size={48}
                  ringColor="var(--emerald)"
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>{s.displayName}</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {s.type === "image" ? "📷 Photo update" : s.text}
                  </div>
                  <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
                    {formatRelative(s.createdAt)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Text Status Composer Modal */}
      {showTextComposer && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Create Text Status</h3>
              <button className="icon-btn" onClick={() => setShowTextComposer(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handlePostText} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div
                style={{
                  background: bgHex,
                  borderRadius: 18,
                  minHeight: 170,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 18,
                }}
              >
                <textarea
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  placeholder="Type a status update..."
                  rows={3}
                  style={{
                    width: "100%",
                    border: "none",
                    outline: "none",
                    background: "transparent",
                    color: "#ffffff",
                    textAlign: "center",
                    fontSize: "1.15rem",
                    fontWeight: 700,
                    resize: "none",
                  }}
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setBgHex(hex)}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: "50%",
                      background: hex,
                      border: bgHex === hex ? "3px solid var(--text)" : "2px solid transparent",
                      cursor: "pointer",
                    }}
                    aria-label={`Color ${hex}`}
                  />
                ))}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTextComposer(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={posting || !statusText.trim()}>
                  <Plus size={15} /> {posting ? "Posting..." : "Post Status"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full-screen Status Viewer */}
      {viewerStatus && (
        <StatusViewerModal
          db={db}
          me={me}
          status={viewerStatus}
          onClose={() => setViewerStatus(null)}
          onOpenChat={onOpenChat}
          onToast={onToast}
        />
      )}
    </div>
  );
}

function StatusViewerModal({ db, me, status, onClose, onOpenChat, onToast }) {
  const [views, setViews] = useState([]);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const isOwner = status.userId === me.userId;

  useEffect(() => {
    recordStatusView(db, status, me).catch(() => {});
    if (!isOwner) return undefined;
    return observeStatusViews(db, status.id, status.userId, setViews);
  }, [db, status, me, isOwner]);

  const handleReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || isOwner) return;
    setSendingReply(true);
    try {
      const target = (await getUserProfile(db, status.userId)) || {
        userId: status.userId,
        displayName: status.displayName,
        photoUrl: status.userPhotoUrl,
      };
      const chatId = await openOrCreateChat(db, me, target);
      await sendMessage(db, {
        chat: { id: chatId, memberUids: [me.userId, status.userId].sort(), unreadCounts: {} },
        uid: me.userId,
        senderName: me.displayName,
        type: "text",
        text: `Replying to status: "${(status.text || "Photo").slice(0, 60)}"\n\n${replyText.trim()}`,
      });
      onToast?.(`Reply sent to ${status.displayName}`);
      onClose();
      onOpenChat?.(chatId);
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="modal-backdrop" style={{ background: "rgba(0,0,0,0.86)" }}>
      <div
        className="modal-card"
        style={{
          maxWidth: 520,
          background: status.type === "image" ? "#0b141a" : status.backgroundColorHex || "#0B3D2E",
          color: "#ffffff",
          border: "1px solid rgba(255,255,255,0.16)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <UserAvatar name={status.displayName} photoUrl={status.userPhotoUrl} size={40} />
            <div>
              <div style={{ fontWeight: 700 }}>{status.displayName}</div>
              <div style={{ fontSize: "0.76rem", opacity: 0.8 }}>{formatRelative(status.createdAt)}</div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 4 }}>
            {!isOwner && (
              <button
                className="icon-btn"
                style={{ color: "#fff" }}
                title="Mute updates from this status"
                onClick={async () => {
                  await muteStatus(db, me.userId, status);
                  onToast?.("Status muted.");
                  onClose();
                }}
              >
                <EyeOff size={18} />
              </button>
            )}
            {isOwner && (
              <button
                className="icon-btn"
                style={{ color: "#fca5a5" }}
                title="Delete status"
                onClick={async () => {
                  await deleteStatus(db, status.id);
                  onToast?.("Status deleted.");
                  onClose();
                }}
              >
                <Trash2 size={18} />
              </button>
            )}
            <button className="icon-btn" style={{ color: "#fff" }} onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        <div
          style={{
            minHeight: 240,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px 12px",
            textAlign: "center",
          }}
        >
          {status.type === "image" && status.mediaUrl && (
            <SmartMedia src={status.mediaUrl} alt="Status" style={{ maxHeight: 360 }} />
          )}
          {status.text && (
            <p style={{ fontSize: "1.28rem", fontWeight: 700, lineHeight: 1.4, margin: "12px 0 0" }}>
              {status.text}
            </p>
          )}
        </div>

        {!isOwner ? (
          <>
            <div style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 12 }}>
              {STATUS_EMOJIS.map((em) => (
                <button
                  key={em}
                  className="btn btn-sm"
                  style={{
                    background: "rgba(255,255,255,0.16)",
                    color: "#fff",
                    fontSize: "1.05rem",
                  }}
                  onClick={async () => {
                    await reactToStatus(db, me.userId, status, em);
                    onToast?.(`Reacted ${em}`);
                  }}
                >
                  {em}
                </button>
              ))}
            </div>
            <form onSubmit={handleReply} style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Reply to ${status.displayName}...`}
                style={{ background: "rgba(0,0,0,0.35)", color: "#fff", borderColor: "rgba(255,255,255,0.25)" }}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={sendingReply || !replyText.trim()}>
                <Send size={16} />
              </button>
            </form>
          </>
        ) : (
          <div style={{ background: "rgba(0,0,0,0.3)", borderRadius: 14, padding: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: "0.86rem", marginBottom: 8 }}>
              <Eye size={16} /> Viewed by {views.length || status.viewCount || 0}
            </div>
            {views.length === 0 ? (
              <div style={{ fontSize: "0.8rem", opacity: 0.78 }}>No viewers yet.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 140, overflowY: "auto" }}>
                {views.map((v) => (
                  <div key={v.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.82rem" }}>
                    <span>{v.viewerName}</span>
                    <span style={{ opacity: 0.72 }}>{formatRelative(v.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
