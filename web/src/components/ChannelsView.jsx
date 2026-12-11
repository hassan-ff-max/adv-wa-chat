import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Eye,
  Image as ImageIcon,
  Megaphone,
  Plus,
  Radio,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  createChannel,
  deleteChannelPost,
  observeChannel,
  observeChannelPosts,
  publishChannelPost,
  reactToChannelPost,
  toggleFollowChannel,
} from "../services/socialService";
import { compressImageFileToDataUri } from "../utils/imageUtils";
import { formatRelative } from "../utils/timeFormatter";
import { EmptyState, ErrorBanner, SmartMedia, UserAvatar } from "./Common";

const POST_EMOJIS = ["👍", "❤️", "🔥", "👏"];

export function ChannelsView({
  db,
  me,
  followedChannels,
  publicChannels,
  selectedChannelId,
  onSelectChannelId,
  platformConfig,
  onToast,
}) {
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const allowPublicChannels = platformConfig?.allowPublicChannels !== false;

  const allChannels = useMemo(() => {
    const map = new Map();
    for (const c of followedChannels) map.set(c.id, c);
    for (const c of publicChannels) {
      if (!map.has(c.id)) map.set(c.id, c);
    }
    const q = search.trim().toLowerCase();
    return [...map.values()].filter((c) => {
      if (!q) return true;
      return (c.name || "").toLowerCase().includes(q) || (c.handle || "").toLowerCase().includes(q);
    });
  }, [followedChannels, publicChannels, search]);

  const activeChannel = allChannels.find((c) => c.id === selectedChannelId) || null;

  return (
    <div className="split-pane">
      <div className={`pane-list ${selectedChannelId ? "mobile-hidden" : ""}`}>
        <div style={{ padding: "12px 14px 8px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Channels</h2>
            {allowPublicChannels && (
              <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>
                <Plus size={15} /> Create
              </button>
            )}
          </div>
          <div style={{ position: "relative" }}>
            <Search
              size={16}
              style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }}
            />
            <input
              className="input"
              style={{ paddingLeft: 36 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search channels by name or @handle..."
            />
          </div>
        </div>

        <div className="list-scroll">
          {allChannels.length === 0 ? (
            <EmptyState
              icon={Radio}
              title="No channels found"
              subtitle="Create a public or private broadcast channel to share updates with followers."
              actionLabel={allowPublicChannels ? "Create Channel" : undefined}
              onAction={allowPublicChannels ? () => setShowCreate(true) : undefined}
            />
          ) : (
            allChannels.map((ch) => {
              const following = (ch.followerUids || []).includes(me.userId);
              return (
                <div
                  key={ch.id}
                  className={`chat-row ${selectedChannelId === ch.id ? "active" : ""}`}
                  onClick={() => onSelectChannelId(ch.id)}
                >
                  <UserAvatar name={ch.name} photoUrl={ch.photoUrl} size={46} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <span style={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {ch.name}
                      </span>
                      <span className="chip" style={{ padding: "2px 8px", fontSize: "0.7rem" }}>
                        {following ? "Following" : ch.visibility}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                      @{ch.handle} · {ch.followerCount || 1} followers
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className={`pane-detail ${!selectedChannelId ? "mobile-hidden" : ""}`}>
        {!selectedChannelId ? (
          <div style={{ flex: 1, display: "grid", placeItems: "center", padding: 24 }}>
            <EmptyState
              icon={Megaphone}
              title="Broadcast Channels"
              subtitle="Follow channels for one-to-many broadcasts, or create your own."
              actionLabel={allowPublicChannels ? "Create Channel" : undefined}
              onAction={allowPublicChannels ? () => setShowCreate(true) : undefined}
            />
          </div>
        ) : (
          <ChannelDetailPane
            db={db}
            me={me}
            channelId={selectedChannelId}
            fallbackChannel={activeChannel}
            onBack={() => onSelectChannelId(null)}
            onToast={onToast}
          />
        )}
      </div>

      {showCreate && (
        <CreateChannelModal
          db={db}
          uid={me.userId}
          onClose={() => setShowCreate(false)}
          onCreated={(id) => {
            setShowCreate(false);
            onSelectChannelId(id);
            onToast?.("Channel created!");
          }}
        />
      )}
    </div>
  );
}

function ChannelDetailPane({ db, me, channelId, fallbackChannel, onBack, onToast }) {
  const [channel, setChannel] = useState(fallbackChannel);
  const [posts, setPosts] = useState([]);
  const [postText, setPostText] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  const imgInputRef = useRef(null);

  useEffect(() => {
    if (!channelId) return undefined;
    return observeChannel(db, channelId, (c) => setChannel(c));
  }, [db, channelId]);

  useEffect(() => {
    if (!channel?.id) return undefined;
    return observeChannelPosts(db, channel, me.userId, setPosts, (err) =>
      setError(err?.message || "Could not load posts.")
    );
  }, [db, channel, me.userId]);

  if (!channel) return null;

  const isAdmin = (channel.adminUids || []).includes(me.userId);
  const isOwner = channel.ownerId === me.userId;
  const following = (channel.followerUids || []).includes(me.userId);
  const canPublish = isAdmin || (channel.allowFollowerPosts && following);

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!postText.trim() || posting) return;
    setPosting(true);
    setError("");
    try {
      await publishChannelPost(db, me.userId, {
        channel,
        authorName: me.displayName,
        type: "text",
        text: postText,
      });
      setPostText("");
    } catch (err) {
      setError(err?.message || "Failed to publish post.");
    } finally {
      setPosting(false);
    }
  };

  const handlePhotoBroadcast = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPosting(true);
    setError("");
    try {
      const dataUri = await compressImageFileToDataUri(file);
      await publishChannelPost(db, me.userId, {
        channel,
        authorName: me.displayName,
        type: "image",
        text: postText.trim(),
        mediaUrl: dataUri,
      });
      setPostText("");
      onToast?.("Photo broadcast published!");
    } catch (err) {
      setError(err?.message || "Failed to broadcast photo.");
    } finally {
      setPosting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div className="topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          {onBack && (
            <button className="icon-btn" onClick={onBack} aria-label="Back to channels">
              <ArrowLeft size={20} />
            </button>
          )}
          <UserAvatar name={channel.name} photoUrl={channel.photoUrl} size={42} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {channel.name}
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              @{channel.handle} · {channel.followerCount || 1} followers
            </div>
          </div>
        </div>

        {!isOwner && (
          <button
            className={`btn btn-sm ${following ? "btn-outline" : "btn-primary"}`}
            onClick={async () => {
              await toggleFollowChannel(db, me.userId, channel);
              onToast?.(following ? `Unfollowed ${channel.name}` : `Following ${channel.name}`);
            }}
          >
            {following ? "Following" : "Follow"}
          </button>
        )}
      </div>

      {error && (
        <div style={{ padding: "8px 12px 0" }}>
          <ErrorBanner message={error} onDismiss={() => setError("")} />
        </div>
      )}

      <div className="messages-scroll">
        {channel.description && (
          <div className="card-subtle" style={{ fontSize: "0.86rem", marginBottom: 6 }}>
            {channel.description}
          </div>
        )}

        {posts.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="No broadcasts yet"
            subtitle={canPublish ? "Publish the first update to your followers below." : "Posts from this channel will appear here."}
          />
        ) : (
          posts.map((post) => {
            const reactionCounts = Object.values(post.reactions || {}).reduce((acc, em) => {
              acc[em] = (acc[em] || 0) + 1;
              return acc;
            }, {});
            return (
              <div key={post.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <span style={{ fontWeight: 700, fontSize: "0.9rem" }}>{post.authorName}</span>
                    <span style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginLeft: 8 }}>
                      {formatRelative(post.createdAt)}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: "0.76rem", color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <Eye size={14} /> {post.viewCount || 1}
                    </span>
                    {(post.authorId === me.userId || isAdmin) && (
                      <button
                        className="icon-btn"
                        style={{ color: "var(--danger)" }}
                        title="Delete post"
                        onClick={async () => {
                          await deleteChannelPost(db, post.id);
                          onToast?.("Post deleted.");
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>

                {post.type === "image" && post.mediaUrl && (
                  <SmartMedia src={post.mediaUrl} alt="Broadcast attachment" style={{ maxHeight: 340 }} />
                )}

                {post.text && <div style={{ whiteSpace: "pre-wrap", fontSize: "0.95rem" }}>{post.text}</div>}

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {POST_EMOJIS.map((em) => (
                    <button
                      key={em}
                      className={`chip ${post.reactions?.[me.userId] === em ? "active" : ""}`}
                      style={{ padding: "3px 9px", fontSize: "0.8rem" }}
                      onClick={() => reactToChannelPost(db, me.userId, post, em)}
                    >
                      {em} {reactionCounts[em] || ""}
                    </button>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {canPublish && (
        <form className="composer-bar" onSubmit={handlePublish}>
          <input ref={imgInputRef} type="file" accept="image/*" hidden onChange={handlePhotoBroadcast} />
          <button
            type="button"
            className="icon-btn"
            onClick={() => imgInputRef.current?.click()}
            title="Broadcast photo"
            disabled={posting}
          >
            <ImageIcon size={20} />
          </button>
          <input
            className="input"
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            placeholder={`Broadcast update to ${channel.name}...`}
          />
          <button type="submit" className="btn btn-primary" disabled={posting || !postText.trim()}>
            <Send size={18} />
          </button>
        </form>
      )}
    </div>
  );
}

function CreateChannelModal({ db, uid, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [allowFollowerPosts, setAllowFollowerPosts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const id = await createChannel(db, uid, {
        name,
        handle,
        description,
        visibility,
        allowFollowerPosts,
      });
      onCreated(id);
    } catch (err) {
      setError(err?.message || "Failed to create channel.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Create Broadcast Channel</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Channel Name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Handle (a-z, 0-9, _)
            <input
              className="input"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="hassan_news"
              required
            />
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Description
            <textarea className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Visibility
            <select className="select" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
              <option value="public">Public (Discoverable)</option>
              <option value="private">Private (Followers only)</option>
            </select>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.86rem" }}>
            <input
              type="checkbox"
              checked={allowFollowerPosts}
              onChange={(e) => setAllowFollowerPosts(e.target.checked)}
            />
            Allow followers to post updates
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? "Creating..." : "Create Channel"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
