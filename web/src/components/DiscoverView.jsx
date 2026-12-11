import React, { useMemo, useState } from "react";
import {
  Ban,
  Building2,
  Flag,
  MessageSquare,
  PhoneOff,
  Radio,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { openOrCreateChat } from "../services/chatService";
import { blockUser, findUserByExactUsername, submitReport } from "../services/userService";
import { ErrorBanner, UserAvatar } from "./Common";
import { ReportModal } from "./ChatsView";

export function DiscoverView({
  db,
  me,
  chats,
  groups,
  channels,
  communities,
  onOpenChat,
  onOpenGroup,
  onOpenChannel,
  onGoCommunities,
  onToast,
}) {
  const [usernameQuery, setUsernameQuery] = useState("");
  const [searchingUser, setSearchingUser] = useState(false);
  const [foundUser, setFoundUser] = useState(undefined);
  const [userError, setUserError] = useState("");
  const [globalQuery, setGlobalQuery] = useState("");
  const [showReportTarget, setShowReportTarget] = useState(null);

  const handleFindUser = async (e) => {
    e.preventDefault();
    setUserError("");
    setSearchingUser(true);
    try {
      const profile = await findUserByExactUsername(db, usernameQuery);
      setFoundUser(profile || null);
    } catch (err) {
      setUserError(err?.message || "Search failed.");
      setFoundUser(undefined);
    } finally {
      setSearchingUser(false);
    }
  };

  const globalResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { chats: [], groups: [], channels: [], communities: [] };
    return {
      chats: chats.filter((c) => {
        const otherUid = (c.memberUids || []).find((id) => id !== me.userId);
        const name = (c.memberNames?.[otherUid] || "").toLowerCase();
        return name.includes(q) || (c.lastMessageText || "").toLowerCase().includes(q);
      }),
      groups: groups.filter((g) => (g.name || "").toLowerCase().includes(q)),
      channels: channels.filter(
        (ch) => (ch.name || "").toLowerCase().includes(q) || (ch.handle || "").toLowerCase().includes(q)
      ),
      communities: communities.filter((cm) => (cm.name || "").toLowerCase().includes(q)),
    };
  }, [globalQuery, chats, groups, channels, communities, me.userId]);

  return (
    <div className="page-container">
      <div>
        <h2 style={{ margin: 0 }}>Discover & Search</h2>
        <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "var(--text-muted)" }}>
          Connect securely by exact @username — email addresses are never exposed publicly.
        </p>
      </div>

      {/* Exact @username lookup */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontWeight: 700, fontSize: "1rem" }}>Find People by @username</div>
        <form onSubmit={handleFindUser} style={{ display: "flex", gap: 8 }}>
          <input
            className="input"
            value={usernameQuery}
            onChange={(e) => setUsernameQuery(e.target.value)}
            placeholder="Enter exact @username (e.g. hassan_official)"
          />
          <button type="submit" className="btn btn-primary" disabled={searchingUser}>
            <Search size={16} /> {searchingUser ? "Searching..." : "Search"}
          </button>
        </form>

        {userError && <ErrorBanner message={userError} onDismiss={() => setUserError("")} />}

        {foundUser === null && (
          <div style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
            No user found with that exact @username.
          </div>
        )}

        {foundUser && (
          <div
            className="card-subtle"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <UserAvatar
                name={foundUser.displayName}
                photoUrl={foundUser.photoUrl}
                size={52}
                online={Boolean(foundUser.online)}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: "1rem" }}>{foundUser.displayName}</div>
                <div style={{ fontSize: "0.84rem", color: "var(--emerald)", fontWeight: 600 }}>
                  @{foundUser.username}
                </div>
                {foundUser.bio && (
                  <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginTop: 2 }}>{foundUser.bio}</div>
                )}
              </div>
            </div>

            {foundUser.userId === me.userId ? (
              <span className="chip active">
                <UserCheck size={14} style={{ marginRight: 4, verticalAlign: "text-bottom" }} /> Your Account
              </span>
            ) : (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={async () => {
                    const chatId = await openOrCreateChat(db, me, foundUser);
                    onOpenChat(chatId);
                  }}
                >
                  <MessageSquare size={15} /> Message Now
                </button>
                <button
                  className="btn btn-danger-outline btn-sm"
                  onClick={async () => {
                    await blockUser(db, me.userId, foundUser);
                    onToast?.(`Blocked @${foundUser.username}`);
                  }}
                >
                  <Ban size={15} /> Block
                </button>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowReportTarget({ targetId: foundUser.userId, targetType: "user" })}
                >
                  <Flag size={15} /> Report
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Global Search */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontWeight: 700, fontSize: "1rem" }}>Global Search</div>
        <input
          className="input"
          value={globalQuery}
          onChange={(e) => setGlobalQuery(e.target.value)}
          placeholder="Search across your chats, groups, channels, and communities..."
        />

        {globalQuery.trim() && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {globalResults.chats.map((c) => {
              const otherUid = (c.memberUids || []).find((id) => id !== me.userId);
              return (
                <button
                  key={c.id}
                  className="btn btn-secondary btn-sm"
                  style={{ justifyContent: "space-between" }}
                  onClick={() => onOpenChat(c.id)}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <MessageSquare size={15} color="var(--emerald)" />
                    {c.memberNames?.[otherUid] || "Chat"}
                  </span>
                  <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>Chat</span>
                </button>
              );
            })}

            {globalResults.groups.map((g) => (
              <button
                key={g.id}
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: "space-between" }}
                onClick={() => onOpenGroup(g)}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Users size={15} color="var(--emerald)" />
                  {g.name}
                </span>
                <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>Group</span>
              </button>
            ))}

            {globalResults.channels.map((ch) => (
              <button
                key={ch.id}
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: "space-between" }}
                onClick={() => onOpenChannel(ch.id)}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Radio size={15} color="var(--emerald)" />
                  {ch.name} (@{ch.handle})
                </span>
                <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>Channel</span>
              </button>
            ))}

            {globalResults.communities.map((cm) => (
              <button
                key={cm.id}
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: "space-between" }}
                onClick={onGoCommunities}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Building2 size={15} color="var(--emerald)" />
                  {cm.name}
                </span>
                <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>Community</span>
              </button>
            ))}

            {globalResults.chats.length === 0 &&
              globalResults.groups.length === 0 &&
              globalResults.channels.length === 0 &&
              globalResults.communities.length === 0 && (
                <div style={{ fontSize: "0.86rem", color: "var(--text-muted)" }}>
                  No matching chats, groups, channels, or communities.
                </div>
              )}
          </div>
        )}
      </div>

      {/* Honest WebRTC / Voice & Video Capability Notice */}
      <div className="card-subtle" style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <PhoneOff size={22} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>Voice & Video Calling Status</div>
          <div style={{ fontSize: "0.84rem", color: "var(--text-muted)", lineHeight: 1.45, marginTop: 4 }}>
            Real-time text, photo sharing, document attachments, 24h statuses, groups, communities, and channels are active.
            Live audio/video calls require a WebRTC signaling server and TURN relays which are not provisioned in this deployment,
            so simulated call buttons are intentionally omitted.
          </div>
        </div>
      </div>

      {showReportTarget && (
        <ReportModal
          onClose={() => setShowReportTarget(null)}
          onSubmit={async ({ reason, details }) => {
            await submitReport(db, me.userId, {
              targetId: showReportTarget.targetId,
              targetType: showReportTarget.targetType,
              reason,
              details,
            });
            onToast?.("Report submitted for admin review.");
            setShowReportTarget(null);
          }}
        />
      )}
    </div>
  );
}
