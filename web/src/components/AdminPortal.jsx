import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Database,
  Eye,
  Flag,
  LogOut,
  MessageSquare,
  RefreshCw,
  ScrollText,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  adminDeleteChannel,
  adminDeleteChat,
  adminDeleteChatMessage,
  adminDeleteGroup,
  adminDeleteUser,
  adminGrantRole,
  adminResolveReport,
  adminRevokeRole,
  adminSavePlatformConfig,
  adminSetUserAccountStatus,
  fetchAdminStats,
  fetchChatMessagesAdmin,
  fetchUserPrivateInfoAdmin,
  observeAdminLogs,
  observeAdminRoles,
  observeAllChannelsAdmin,
  observeAllChatsAdmin,
  observeAllGroupsAdmin,
  observeAllUsersAdmin,
  observeReportsAdmin,
} from "../services/adminService";
import { DEFAULT_PLATFORM_CONFIG } from "../services/socialService";
import { BOOTSTRAP_ADMIN_EMAIL } from "../services/userService";
import { formatFull, formatRelative } from "../utils/timeFormatter";
import { ErrorBanner, LoadingState, UserAvatar } from "./Common";

const ADMIN_TABS = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "users", label: "Users", icon: Users },
  { id: "reports", label: "Reports", icon: Flag },
  { id: "spaces", label: "Chats & Spaces", icon: MessageSquare },
  { id: "roles", label: "Roles", icon: ShieldCheck },
  { id: "settings", label: "Platform Settings", icon: Settings },
  { id: "logs", label: "Audit Logs", icon: ScrollText },
];

export function AdminPortal({
  db,
  authUser,
  firebaseReady,
  firebaseError,
  adminStatus,
  platformConfig,
  onGoogleSignIn,
  onSignOut,
  onBackToApp,
  onOpenFirebaseSetup,
  onToast,
}) {
  const [activeTab, setActiveTab] = useState("overview");
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [roles, setRoles] = useState([]);
  const [logs, setLogs] = useState([]);
  const [chats, setChats] = useState([]);
  const [groups, setGroups] = useState([]);
  const [channels, setChannels] = useState([]);
  const [error, setError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [userSearch, setUserSearch] = useState("");
  const [reportFilter, setReportFilter] = useState("all");
  const [inspectedUser, setInspectedUser] = useState(null);
  const [inspectedUserPrivate, setInspectedUserPrivate] = useState(null);
  const [inspectedChat, setInspectedChat] = useState(null);
  const [inspectedChatMsgs, setInspectedChatMsgs] = useState([]);

  const [roleUid, setRoleUid] = useState("");
  const [roleEmail, setRoleEmail] = useState("");
  const [roleType, setRoleType] = useState("moderator");

  const [cfgForm, setCfgForm] = useState(DEFAULT_PLATFORM_CONFIG);
  const [savingCfg, setSavingCfg] = useState(false);

  useEffect(() => {
    setCfgForm({ ...DEFAULT_PLATFORM_CONFIG, ...(platformConfig || {}) });
  }, [platformConfig]);

  const loadStats = async () => {
    if (!db || !adminStatus?.isAdmin) return;
    try {
      const s = await fetchAdminStats(db);
      setStats(s);
    } catch (err) {
      setError(err?.message || "Failed to refresh admin statistics.");
    }
  };

  useEffect(() => {
    if (!db || !authUser || !adminStatus?.isAdmin) return undefined;
    loadStats();
    const unsubs = [
      observeAllUsersAdmin(db, setUsers, (e) => setError(e.message)),
      observeReportsAdmin(db, setReports, (e) => setError(e.message)),
      observeAdminRoles(db, setRoles, (e) => setError(e.message)),
      observeAdminLogs(db, setLogs, (e) => setError(e.message)),
      observeAllChatsAdmin(db, setChats, (e) => setError(e.message)),
      observeAllGroupsAdmin(db, setGroups, (e) => setError(e.message)),
      observeAllChannelsAdmin(db, setChannels, (e) => setError(e.message)),
    ];
    return () => unsubs.forEach((u) => u());
  }, [db, authUser, adminStatus?.isAdmin]);

  const actor = useMemo(
    () => ({
      uid: authUser?.uid || "",
      displayName: authUser?.displayName || authUser?.email || "Admin",
    }),
    [authUser]
  );

  // 1) Admin Login Gate
  if (!authUser) {
    return (
      <div className="auth-page">
        <div className="modal-card" style={{ maxWidth: 460 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <div
              style={{
                width: 50,
                height: 50,
                borderRadius: 14,
                background: "rgba(255, 176, 32, 0.16)",
                color: "var(--admin-gold)",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Shield size={26} />
            </div>
            <div>
              <h2 style={{ margin: 0 }}>Hassan X Admin Portal</h2>
              <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Authorized administrators only
              </div>
            </div>
          </div>

          <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", lineHeight: 1.5 }}>
            Sign in with an authorized Google account. Administrative reads and writes are strictly verified server-side by
            Cloud Firestore Security Rules.
          </p>

          {(error || (!firebaseReady && firebaseError)) && (
            <ErrorBanner message={error || firebaseError} onDismiss={() => setError("")} />
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
            <button
              className="btn btn-primary"
              disabled={authBusy || !firebaseReady}
              onClick={async () => {
                setAuthBusy(true);
                setError("");
                try {
                  await onGoogleSignIn();
                } catch (err) {
                  setError(err?.message || "Admin sign-in failed.");
                } finally {
                  setAuthBusy(false);
                }
              }}
            >
              <ShieldCheck size={18} />
              {authBusy ? "Verifying Google Session..." : "Sign In with Google (Admin)"}
            </button>

            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <button className="btn btn-outline btn-sm" onClick={onOpenFirebaseSetup}>
                <Database size={14} /> Firebase Config
              </button>
              <button className="btn btn-secondary btn-sm" onClick={onBackToApp}>
                <ArrowLeft size={14} /> Back to Chat App
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2) Server-verified Authorization Gate
  if (adminStatus.checking) {
    return (
      <div className="auth-page">
        <div className="modal-card" style={{ maxWidth: 420 }}>
          <LoadingState message="Verifying administrator privileges..." />
        </div>
      </div>
    );
  }

  if (!adminStatus.isAdmin) {
    return (
      <div className="auth-page">
        <div className="modal-card" style={{ maxWidth: 460, textAlign: "center" }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: "50%",
              background: "var(--danger-bg)",
              color: "var(--danger)",
              display: "grid",
              placeItems: "center",
              margin: "0 auto 14px",
            }}
          >
            <ShieldAlert size={32} />
          </div>
          <h2 style={{ margin: "0 0 8px" }}>403 — Admin Access Denied</h2>
          <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", lineHeight: 1.5, marginBottom: 16 }}>
            Signed in as <strong>{authUser.email}</strong>. This account does not have an active role in{" "}
            <code>/adminRoles</code>. Firestore Security Rules block all administrative queries for standard users.
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: 10 }}>
            <button className="btn btn-secondary" onClick={onBackToApp}>
              <ArrowLeft size={16} /> Back to Chat App
            </button>
            <button className="btn btn-danger" onClick={onSignOut}>
              <LogOut size={16} /> Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3) Authorized Admin Dashboard
  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.username || "").toLowerCase().includes(q) ||
      (u.displayName || "").toLowerCase().includes(q) ||
      (u.userId || "").toLowerCase().includes(q)
    );
  });

  const filteredReports = reports.filter((r) => reportFilter === "all" || r.status === reportFilter);

  const openInspectUser = async (u) => {
    setInspectedUser(u);
    setInspectedUserPrivate(null);
    try {
      const priv = await fetchUserPrivateInfoAdmin(db, u.userId);
      setInspectedUserPrivate(priv || { email: "(No private doc found)" });
    } catch (err) {
      setInspectedUserPrivate({ email: `Error: ${err.message}` });
    }
  };

  const openInspectChat = async (c) => {
    setInspectedChat(c);
    setInspectedChatMsgs([]);
    try {
      const msgs = await fetchChatMessagesAdmin(db, c.id);
      setInspectedChatMsgs(msgs);
    } catch (err) {
      setError(err?.message || "Could not load chat messages.");
    }
  };

  return (
    <div className="admin-shell">
      {/* Top Bar */}
      <div className="topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Shield size={24} color="var(--admin-gold)" />
          <div>
            <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>Hassan X Admin Panel</div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              {authUser.email} · Role: <strong style={{ color: "var(--admin-gold)" }}>{adminStatus.role}</strong>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-secondary btn-sm" onClick={loadStats}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="btn btn-outline btn-sm" onClick={onBackToApp}>
            <ArrowLeft size={14} /> Chat App
          </button>
          <button className="btn btn-danger-outline btn-sm" onClick={onSignOut}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ background: "var(--surface)", borderBottom: "1px solid var(--outline)", padding: "10px 16px" }}>
        <div className="chips-row">
          {ADMIN_TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                className={`chip ${activeTab === t.id ? "active" : ""}`}
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                onClick={() => setActiveTab(t.id)}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="page-container" style={{ width: "100%" }}>
        {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

        {/* OVERVIEW */}
        {activeTab === "overview" && (
          <>
            <div className="admin-grid">
              {[
                { label: "Total Users", value: stats?.totalUsers ?? users.length },
                { label: "Active Accounts", value: stats?.activeUsers ?? users.filter((u) => u.accountStatus === "active").length },
                { label: "Online Now", value: stats?.onlineUsers ?? users.filter((u) => u.online).length },
                { label: "Restricted / Banned", value: stats?.bannedUsers ?? 0 },
                { label: "1:1 Chats", value: stats?.totalChats ?? chats.length },
                { label: "Groups", value: stats?.totalGroups ?? groups.length },
                { label: "Channels", value: stats?.totalChannels ?? channels.length },
                { label: "Communities", value: stats?.totalCommunities ?? 0 },
                { label: "Pending Reports", value: stats?.pendingReports ?? reports.filter((r) => r.status === "pending").length },
              ].map((kpi) => (
                <div key={kpi.label} className="card">
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>{kpi.label}</div>
                  <div style={{ fontSize: "1.8rem", fontWeight: 800, marginTop: 4, color: "var(--emerald)" }}>
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="card">
              <h3 style={{ margin: "0 0 8px" }}>Security & Authorization Architecture</h3>
              <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--text-muted)", lineHeight: 1.5 }}>
                All user suspensions, bans, deletions, report resolutions, message moderation, platform configuration updates,
                and role grants are enforced by Firebase Auth + Cloud Firestore Security Rules (<code>isAdmin()</code>) and recorded
                in the immutable <code>/adminLogs</code> collection.
              </p>
            </div>
          </>
        )}

        {/* USERS */}
        {activeTab === "users" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <input
              className="input"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by @username, display name, or UID..."
            />

            {filteredUsers.map((u) => (
              <div
                key={u.id}
                className="card"
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <UserAvatar name={u.displayName} photoUrl={u.photoUrl} size={46} online={Boolean(u.online)} />
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong>{u.displayName}</strong>
                      <span className={`status-pill status-${u.accountStatus || "active"}`}>
                        {u.accountStatus || "active"}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                      @{u.username} · UID: <code>{u.userId}</code>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => openInspectUser(u)}>
                    <Eye size={14} /> Details
                  </button>
                  {u.accountStatus !== "active" ? (
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        await adminSetUserAccountStatus(db, actor, u, "active");
                        onToast?.(`Activated @${u.username}`);
                      }}
                    >
                      <UserCheck size={14} /> Activate / Unblock
                    </button>
                  ) : (
                    <>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={async () => {
                          await adminSetUserAccountStatus(db, actor, u, "suspended");
                          onToast?.(`Suspended @${u.username}`);
                        }}
                      >
                        Suspend
                      </button>
                      <button
                        className="btn btn-danger-outline btn-sm"
                        onClick={async () => {
                          await adminSetUserAccountStatus(db, actor, u, "banned");
                          onToast?.(`Banned @${u.username}`);
                        }}
                      >
                        <Ban size={14} /> Ban
                      </button>
                    </>
                  )}
                  <button
                    className="btn btn-danger btn-sm"
                    disabled={u.userId === actor.uid}
                    onClick={async () => {
                      if (!window.confirm(`Permanently remove user @${u.username} (${u.userId})?`)) return;
                      await adminDeleteUser(db, actor, u);
                      onToast?.(`Removed @${u.username}`);
                    }}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* REPORTS */}
        {activeTab === "reports" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="chips-row">
              {["all", "pending", "resolved", "dismissed"].map((f) => (
                <button
                  key={f}
                  className={`chip ${reportFilter === f ? "active" : ""}`}
                  onClick={() => setReportFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>

            {filteredReports.length === 0 ? (
              <div className="card">No reports match this filter.</div>
            ) : (
              filteredReports.map((r) => (
                <div key={r.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <div>
                      <strong>{r.reason}</strong>{" "}
                      <span className="chip" style={{ padding: "2px 8px", fontSize: "0.72rem" }}>
                        {r.targetType}
                      </span>
                    </div>
                    <span className={`status-pill ${r.status === "pending" ? "status-suspended" : "status-active"}`}>
                      {r.status}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                    Target: <code>{r.targetId}</code> · Reporter: <code>{r.reporterUid}</code> ·{" "}
                    {formatRelative(r.createdAt)}
                  </div>
                  {r.details && <div style={{ fontSize: "0.88rem" }}>{r.details}</div>}
                  {r.status === "pending" && (
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={async () => {
                          await adminResolveReport(db, actor, r, "resolved");
                          onToast?.("Report resolved.");
                        }}
                      >
                        <CheckCircle2 size={14} /> Resolve
                      </button>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={async () => {
                          await adminResolveReport(db, actor, r, "dismissed");
                          onToast?.("Report dismissed.");
                        }}
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* CHATS & SPACES MODERATION */}
        {activeTab === "spaces" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="card">
              <h3 style={{ margin: "0 0 10px" }}>1:1 Chats ({chats.length})</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {chats.map((c) => (
                  <div
                    key={c.id}
                    className="card-subtle"
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}
                  >
                    <div>
                      <strong>{Object.values(c.memberNames || {}).join(" ↔ ") || c.id}</strong>
                      <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                        Last: {c.lastMessageText || "(empty)"} · ID: <code>{c.id}</code>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => openInspectChat(c)}>
                        <Eye size={14} /> Moderate Messages
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={async () => {
                          if (!window.confirm(`Delete chat ${c.id} and all its messages?`)) return;
                          await adminDeleteChat(db, actor, c.id);
                          onToast?.("Chat deleted.");
                        }}
                      >
                        <Trash2 size={14} /> Delete Chat
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h3 style={{ margin: "0 0 10px" }}>Groups ({groups.length})</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {groups.map((g) => (
                  <div
                    key={g.id}
                    className="card-subtle"
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}
                  >
                    <div>
                      <strong>{g.name}</strong> ({g.memberCount || g.memberUids?.length || 1} members)
                      <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{g.description || g.id}</div>
                    </div>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={async () => {
                        if (!window.confirm(`Delete group "${g.name}"?`)) return;
                        await adminDeleteGroup(db, actor, g);
                        onToast?.("Group deleted.");
                      }}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h3 style={{ margin: "0 0 10px" }}>Channels ({channels.length})</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {channels.map((ch) => (
                  <div
                    key={ch.id}
                    className="card-subtle"
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}
                  >
                    <div>
                      <strong>{ch.name}</strong> (@{ch.handle}) · {ch.followerCount || 1} followers
                    </div>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={async () => {
                        if (!window.confirm(`Delete channel "@${ch.handle}"?`)) return;
                        await adminDeleteChannel(db, actor, ch);
                        onToast?.("Channel deleted.");
                      }}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ROLES */}
        {activeTab === "roles" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="card">
              <h3 style={{ margin: "0 0 6px" }}>Bootstrap Super Admin</h3>
              <div style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
                Owner email verified by Firebase Auth: <strong>{BOOTSTRAP_ADMIN_EMAIL}</strong>
              </div>
            </div>

            <form
              className="card"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await adminGrantRole(db, actor, {
                    targetUid: roleUid.trim(),
                    targetEmail: roleEmail.trim(),
                    role: roleType,
                  });
                  setRoleUid("");
                  setRoleEmail("");
                  onToast?.("Admin role granted.");
                } catch (err) {
                  setError(err?.message || "Failed to grant role.");
                }
              }}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <h3 style={{ margin: 0 }}>Grant Admin / Moderator Role</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
                <input
                  className="input"
                  value={roleUid}
                  onChange={(e) => setRoleUid(e.target.value)}
                  placeholder="Target User UID"
                  required
                />
                <input
                  className="input"
                  value={roleEmail}
                  onChange={(e) => setRoleEmail(e.target.value)}
                  placeholder="Target Email"
                  required
                />
                <select className="select" value={roleType} onChange={(e) => setRoleType(e.target.value)}>
                  <option value="moderator">moderator</option>
                  <option value="super_admin">super_admin</option>
                </select>
              </div>
              <button type="submit" className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }}>
                <ShieldCheck size={15} /> Grant Role
              </button>
            </form>

            <div className="card">
              <h3 style={{ margin: "0 0 10px" }}>Assigned Roles ({roles.length})</h3>
              {roles.length === 0 ? (
                <div style={{ fontSize: "0.86rem", color: "var(--text-muted)" }}>No additional admin roles assigned yet.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {roles.map((r) => (
                    <div
                      key={r.id}
                      className="card-subtle"
                      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}
                    >
                      <div>
                        <strong>{r.email || r.userId}</strong>{" "}
                        <span className="chip active">{r.role}</span>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>UID: {r.userId}</div>
                      </div>
                      <button
                        className="btn btn-danger-outline btn-sm"
                        onClick={async () => {
                          if (!window.confirm(`Revoke admin role from ${r.email || r.userId}?`)) return;
                          await adminRevokeRole(db, actor, r.userId, r.email);
                          onToast?.("Role revoked.");
                        }}
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PLATFORM SETTINGS */}
        {activeTab === "settings" && (
          <form
            className="card"
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingCfg(true);
              try {
                await adminSavePlatformConfig(db, actor, cfgForm);
                onToast?.("Platform settings saved & synced!");
              } catch (err) {
                setError(err?.message || "Failed to save platform settings.");
              } finally {
                setSavingCfg(false);
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: 12 }}
          >
            <h3 style={{ margin: 0 }}>Global Platform Settings</h3>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={Boolean(cfgForm.maintenanceMode)}
                onChange={(e) => setCfgForm({ ...cfgForm, maintenanceMode: e.target.checked })}
              />
              Maintenance Mode (locks out non-admin users)
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={Boolean(cfgForm.allowNewRegistrations)}
                onChange={(e) => setCfgForm({ ...cfgForm, allowNewRegistrations: e.target.checked })}
              />
              Allow New User Registrations
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={Boolean(cfgForm.allowPublicChannels)}
                onChange={(e) => setCfgForm({ ...cfgForm, allowPublicChannels: e.target.checked })}
              />
              Allow Creating New Public Channels
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={Boolean(cfgForm.allowStatusUpdates)}
                onChange={(e) => setCfgForm({ ...cfgForm, allowStatusUpdates: e.target.checked })}
              />
              Allow 24h Status Updates
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={Boolean(cfgForm.announcementEnabled)}
                onChange={(e) => setCfgForm({ ...cfgForm, announcementEnabled: e.target.checked })}
              />
              Show Global Top Announcement Banner
            </label>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Global Announcement Text
              <input
                className="input"
                value={cfgForm.announcementBanner || ""}
                onChange={(e) => setCfgForm({ ...cfgForm, announcementBanner: e.target.value })}
                placeholder="Welcome to Hassan X Chat Web!"
              />
            </label>
            <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Max Message Length (100 - 2000)
              <input
                className="input"
                type="number"
                min={100}
                max={2000}
                value={cfgForm.maxMessageLength || 2000}
                onChange={(e) => setCfgForm({ ...cfgForm, maxMessageLength: Number(e.target.value) })}
              />
            </label>
            <button type="submit" className="btn btn-primary" style={{ alignSelf: "flex-start" }} disabled={savingCfg}>
              {savingCfg ? "Saving..." : "Save Platform Settings"}
            </button>
          </form>
        )}

        {/* AUDIT LOGS */}
        {activeTab === "logs" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {logs.length === 0 ? (
              <div className="card">No audit logs recorded yet.</div>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="card" style={{ padding: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <strong style={{ color: "var(--emerald)" }}>{l.action}</strong>
                    <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>{formatFull(l.createdAt)}</span>
                  </div>
                  <div style={{ fontSize: "0.86rem", marginTop: 4 }}>{l.details}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 3 }}>
                    Actor: {l.actorName} (<code>{l.actorUid}</code>)
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Inspect User Modal */}
      {inspectedUser && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>User Details</h3>
              <button className="icon-btn" onClick={() => setInspectedUser(null)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.88rem" }}>
              <div><strong>Name:</strong> {inspectedUser.displayName}</div>
              <div><strong>Username:</strong> @{inspectedUser.username}</div>
              <div><strong>UID:</strong> <code>{inspectedUser.userId}</code></div>
              <div><strong>Status:</strong> {inspectedUser.accountStatus}</div>
              <div><strong>Bio:</strong> {inspectedUser.bio || "—"}</div>
              <div><strong>Private Email:</strong> {inspectedUserPrivate?.email || "Loading..."}</div>
              <div><strong>Created:</strong> {formatFull(inspectedUser.createdAt)}</div>
            </div>
          </div>
        </div>
      )}

      {/* Inspect Chat Messages Modal */}
      {inspectedChat && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 580 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Chat Moderation: {Object.values(inspectedChat.memberNames || {}).join(" ↔ ")}</h3>
              <button className="icon-btn" onClick={() => setInspectedChat(null)}>
                <X size={18} />
              </button>
            </div>
            {inspectedChatMsgs.length === 0 ? (
              <div style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>No messages in this chat.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 380, overflowY: "auto" }}>
                {inspectedChatMsgs.map((m) => (
                  <div
                    key={m.id}
                    className="card-subtle"
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}
                  >
                    <div>
                      <div style={{ fontSize: "0.78rem", fontWeight: 700 }}>
                        {m.senderName} · {formatFull(m.createdAt)}
                      </div>
                      <div style={{ fontSize: "0.88rem", marginTop: 2 }}>{m.text || `[${m.type}]`}</div>
                    </div>
                    <button
                      className="btn btn-danger-outline btn-sm"
                      onClick={async () => {
                        await adminDeleteChatMessage(db, actor, inspectedChat.id, m.id);
                        setInspectedChatMsgs((prev) => prev.filter((x) => x.id !== m.id));
                        onToast?.("Message deleted by moderator.");
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
