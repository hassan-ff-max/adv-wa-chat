import React, { useMemo, useState } from "react";
import {
  Building2,
  Link as LinkIcon,
  Megaphone,
  Plus,
  Users,
  X,
} from "lucide-react";
import {
  createCommunity,
  linkGroupToCommunity,
  postCommunityAnnouncement,
  toggleJoinCommunity,
} from "../services/socialService";
import { EmptyState, ErrorBanner } from "./Common";

export function CommunitiesView({
  db,
  me,
  myCommunities,
  publicCommunities,
  myGroups,
  onOpenGroup,
  onToast,
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [selectedCommunityId, setSelectedCommunityId] = useState(null);
  const [error, setError] = useState("");

  const mergedCommunities = useMemo(() => {
    const map = new Map();
    for (const c of myCommunities) map.set(c.id, c);
    for (const c of publicCommunities) {
      if (!map.has(c.id)) map.set(c.id, c);
    }
    return [...map.values()];
  }, [myCommunities, publicCommunities]);

  const selectedCommunity = mergedCommunities.find((c) => c.id === selectedCommunityId) || null;

  return (
    <div className="page-container">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0 }}>Communities</h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "var(--text-muted)" }}>
            Organize related groups under one announcement board.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> New Community
        </button>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      {mergedCommunities.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No communities yet"
          subtitle="Create a community to broadcast announcements and link multiple topic groups."
          actionLabel="Create Community"
          onAction={() => setShowCreate(true)}
        />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: 12 }}>
          {mergedCommunities.map((c) => {
            const joined = (c.memberUids || []).includes(me.userId);
            const isOwner = c.ownerId === me.userId;
            return (
              <div
                key={c.id}
                className="card"
                style={{ display: "flex", flexDirection: "column", gap: 10, cursor: "pointer" }}
                onClick={() => setSelectedCommunityId(c.id)}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 14,
                        background: "var(--emerald-container)",
                        color: "var(--on-emerald-container)",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <Building2 size={22} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "1rem" }}>{c.name}</div>
                      <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                        {c.memberUids?.length || 1} members · {c.groupIds?.length || 0} linked groups
                      </div>
                    </div>
                  </div>
                  <span className="chip">{c.visibility}</span>
                </div>

                {c.description && (
                  <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-muted)" }}>{c.description}</p>
                )}

                {c.announcementText && (
                  <div
                    className="card-subtle"
                    style={{ padding: "8px 10px", fontSize: "0.82rem", display: "flex", gap: 8, alignItems: "flex-start" }}
                  >
                    <Megaphone size={15} color="var(--emerald)" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{c.announcementText}</span>
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedCommunityId(c.id);
                    }}
                  >
                    Open Space
                  </button>
                  {!isOwner && (
                    <button
                      className={`btn btn-sm ${joined ? "btn-outline" : "btn-primary"}`}
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          await toggleJoinCommunity(db, me.userId, c);
                          onToast?.(joined ? `Left ${c.name}` : `Joined ${c.name}`);
                        } catch (err) {
                          setError(err?.message || "Failed to update membership.");
                        }
                      }}
                    >
                      {joined ? "Joined" : "Join"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showCreate && (
        <CreateCommunityModal
          db={db}
          uid={me.userId}
          onClose={() => setShowCreate(false)}
          onCreated={(id) => {
            setShowCreate(false);
            setSelectedCommunityId(id);
            onToast?.("Community created!");
          }}
        />
      )}

      {selectedCommunity && (
        <CommunityDetailModal
          db={db}
          me={me}
          community={selectedCommunity}
          myGroups={myGroups}
          onClose={() => setSelectedCommunityId(null)}
          onOpenGroup={(g) => {
            setSelectedCommunityId(null);
            onOpenGroup?.(g);
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}

function CreateCommunityModal({ db, uid, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const id = await createCommunity(db, uid, { name, description, announcement, visibility });
      onCreated(id);
    } catch (err) {
      setError(err?.message || "Could not create community.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Create Community</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Community Name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Description
            <textarea className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Welcome Announcement
            <input className="input" value={announcement} onChange={(e) => setAnnouncement(e.target.value)} />
          </label>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Visibility
            <select className="select" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
              <option value="public">Public</option>
              <option value="private">Private</option>
            </select>
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? "Creating..." : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CommunityDetailModal({ db, me, community, myGroups, onClose, onOpenGroup, onToast }) {
  const isAdmin = (community.adminUids || []).includes(me.userId);
  const [announcement, setAnnouncement] = useState(community.announcementText || "");
  const [saving, setSaving] = useState(false);

  const linkedGroupIds = community.groupIds || [];
  const linkedGroups = myGroups.filter((g) => linkedGroupIds.includes(g.id));
  const linkableAdminGroups = myGroups.filter(
    (g) => (g.adminUids || []).includes(me.userId) && !linkedGroupIds.includes(g.id)
  );

  const handleSaveAnnouncement = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await postCommunityAnnouncement(db, me.userId, community, announcement);
      onToast?.("Community announcement updated!");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 560 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div>
            <h3 style={{ margin: 0 }}>{community.name}</h3>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
              {community.memberUids?.length || 1} members · {linkedGroupIds.length} linked groups
            </span>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {community.description && (
          <p style={{ margin: "0 0 12px", fontSize: "0.88rem", color: "var(--text-muted)" }}>{community.description}</p>
        )}

        <div className="card-subtle" style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: "0.86rem", marginBottom: 6 }}>
            <Megaphone size={16} color="var(--emerald)" /> Announcement Board
          </div>
          {isAdmin ? (
            <form onSubmit={handleSaveAnnouncement} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <textarea
                className="textarea"
                rows={2}
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm" style={{ alignSelf: "flex-end" }} disabled={saving}>
                {saving ? "Posting..." : "Update Announcement"}
              </button>
            </form>
          ) : (
            <div style={{ fontSize: "0.9rem" }}>{community.announcementText || "No announcement posted yet."}</div>
          )}
        </div>

        <div style={{ fontWeight: 700, fontSize: "0.9rem", marginBottom: 8 }}>Linked Groups</div>
        {linkedGroups.length === 0 ? (
          <div style={{ fontSize: "0.84rem", color: "var(--text-muted)", marginBottom: 12 }}>
            No linked groups visible to your account yet.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
            {linkedGroups.map((g) => (
              <div
                key={g.id}
                className="card"
                style={{ padding: 10, display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}
                onClick={() => onOpenGroup(g)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Users size={17} color="var(--emerald)" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>{g.name}</div>
                    <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>{g.memberCount || 1} members</div>
                  </div>
                </div>
                <span className="btn btn-secondary btn-sm">Open Chat</span>
              </div>
            ))}
          </div>
        )}

        {isAdmin && linkableAdminGroups.length > 0 && (
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.84rem", marginBottom: 6, color: "var(--text-muted)" }}>
              + Link Your Existing Admin Groups
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {linkableAdminGroups.map((g) => (
                <button
                  key={g.id}
                  className="btn btn-outline btn-sm"
                  onClick={async () => {
                    await linkGroupToCommunity(db, me.userId, community, g.id);
                    onToast?.(`Linked group "${g.name}"`);
                  }}
                >
                  <LinkIcon size={14} /> Link {g.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
