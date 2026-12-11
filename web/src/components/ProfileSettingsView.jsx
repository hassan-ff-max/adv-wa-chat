import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  Camera,
  CheckCircle2,
  Database,
  Info,
  LogOut,
  Save,
  Shield,
  Sparkles,
  UserX,
  X,
} from "lucide-react";
import { markNotificationRead } from "../services/socialService";
import {
  generateUsernameSuggestions,
  isUsernameAvailable,
  unblockUser,
  updatePrivateSettings,
  updateProfile,
} from "../services/userService";
import { compressImageFileToDataUri } from "../utils/imageUtils";
import { formatRelative } from "../utils/timeFormatter";
import { ErrorBanner, UserAvatar } from "./Common";

export function ProfileSettingsView({
  db,
  auth,
  me,
  privateInfo,
  blockedUsers,
  notifications,
  prefs,
  isAdmin,
  firebaseInfo,
  onUpdatePrefs,
  onBack,
  onOpenFirebaseSetup,
  onGoAdmin,
  onSignOut,
  onToast,
}) {
  const [displayName, setDisplayName] = useState(me.displayName || "");
  const [username, setUsername] = useState(me.username || "");
  const [bio, setBio] = useState(me.bio || "");
  const [photoPreview, setPhotoPreview] = useState(me.photoUrl || "");
  const [pendingPhotoDataUri, setPendingPhotoDataUri] = useState(null);
  const [showLastSeen, setShowLastSeen] = useState(me.showLastSeen !== false);
  const [profileVisibility, setProfileVisibility] = useState(me.profileVisibility || "everyone");

  const [suggestions, setSuggestions] = useState(() =>
    generateUsernameSuggestions(me.displayName, auth.currentUser?.email)
  );
  const [availabilityMsg, setAvailabilityMsg] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState("");

  const [notifPermission, setNotifPermission] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );
  const [showInbox, setShowInbox] = useState(false);
  const [showAbout, setShowAbout] = useState(false);

  const avatarInputRef = useRef(null);

  useEffect(() => {
    setDisplayName(me.displayName || "");
    setUsername(me.username || "");
    setBio(me.bio || "");
    if (!pendingPhotoDataUri) {
      setPhotoPreview(me.photoUrl || "");
    }
    setShowLastSeen(me.showLastSeen !== false);
    setProfileVisibility(me.profileVisibility || "everyone");
  }, [me, pendingPhotoDataUri]);

  const handleAvatarPicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUri = await compressImageFileToDataUri(file, { maxDimension: 512, maxBytes: 160000 });
      setPendingPhotoDataUri(dataUri);
      setPhotoPreview(dataUri);
    } catch (err) {
      setError(err?.message || "Could not process avatar image.");
    }
  };

  const handleCheckUsername = async () => {
    setAvailabilityMsg(null);
    setError("");
    try {
      const ok = await isUsernameAvailable(db, auth, username);
      setAvailabilityMsg(
        ok
          ? { ok: true, text: `@${username.trim().toLowerCase()} is available!` }
          : { ok: false, text: `@${username.trim().toLowerCase()} is already taken.` }
      );
    } catch (err) {
      setAvailabilityMsg({ ok: false, text: err?.message || "Invalid username." });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setError("");
    try {
      await updateProfile(db, auth, {
        displayName,
        newUsername: username,
        bio,
        photoUrl: pendingPhotoDataUri,
        showLastSeen,
        profileVisibility,
      });
      setPendingPhotoDataUri(null);
      setAvailabilityMsg(null);
      onToast?.("Profile saved!");
    } catch (err) {
      setError(err?.message || "Failed to save profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePrivateToggle = async (field, value) => {
    try {
      await updatePrivateSettings(db, me.userId, {
        notifyMessages: privateInfo?.notifyMessages ?? true,
        notifyGroups: privateInfo?.notifyGroups ?? true,
        notifyChannels: privateInfo?.notifyChannels ?? true,
        notifyStatuses: privateInfo?.notifyStatuses ?? true,
        readReceipts: privateInfo?.readReceipts ?? true,
        language: privateInfo?.language || "English",
        [field]: value,
      });
      onToast?.("Privacy & notification settings updated.");
    } catch (err) {
      setError(err?.message || "Failed to update settings.");
    }
  };

  const handleRequestBrowserNotifications = async () => {
    if (typeof Notification === "undefined") {
      onToast?.("Web Notifications are not supported in this browser.");
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    onToast?.(`Browser notification permission: ${perm}`);
  };

  const unreadNotifs = notifications.filter((n) => !n.read).length;

  return (
    <div className="page-container">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {onBack && (
            <button className="icon-btn" onClick={onBack} aria-label="Back">
              <ArrowLeft size={20} />
            </button>
          )}
          <div>
            <h2 style={{ margin: 0 }}>Profile & Settings</h2>
            <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
              {privateInfo?.email || auth.currentUser?.email}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowInbox(true)}>
            <Bell size={15} /> Inbox {unreadNotifs > 0 ? `(${unreadNotifs})` : ""}
          </button>
          {isAdmin && (
            <button
              className="btn btn-outline btn-sm"
              onClick={onGoAdmin}
              style={{ borderColor: "var(--admin-gold)", color: "var(--admin-gold)" }}
            >
              <Shield size={15} /> Admin Portal
            </button>
          )}
          <button className="btn btn-danger-outline btn-sm" onClick={onSignOut}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      {/* Profile Editor Card */}
      <form className="card" onSubmit={handleSaveProfile} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <UserAvatar name={displayName || me.displayName} photoUrl={photoPreview} size={74} online />
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <input ref={avatarInputRef} type="file" accept="image/*" hidden onChange={handleAvatarPicked} />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => avatarInputRef.current?.click()}
            >
              <Camera size={15} /> Change Profile Photo
            </button>
            <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              Automatically resized & compressed for fast real-time sync.
            </span>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Display Name
            <input
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          </label>

          <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
            Unique @username
            <div style={{ display: "flex", gap: 6 }}>
              <input
                className="input"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setAvailabilityMsg(null);
                }}
                required
              />
              <button type="button" className="btn btn-outline btn-sm" onClick={handleCheckUsername}>
                Check
              </button>
            </div>
          </label>
        </div>

        {availabilityMsg && (
          <div style={{ fontSize: "0.84rem", fontWeight: 600, color: availabilityMsg.ok ? "var(--emerald)" : "var(--danger)" }}>
            {availabilityMsg.text}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.78rem", color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 4 }}>
            <Sparkles size={13} /> Suggestions:
          </span>
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              onClick={() => {
                setUsername(s);
                setAvailabilityMsg(null);
              }}
            >
              @{s}
            </button>
          ))}
          <button
            type="button"
            className="chip"
            onClick={() => setSuggestions(generateUsernameSuggestions(displayName, auth.currentUser?.email))}
          >
            Refresh
          </button>
        </div>

        <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>
          About / Bio
          <textarea className="textarea" rows={2} value={bio} onChange={(e) => setBio(e.target.value)} />
        </label>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem" }}>
            <input
              type="checkbox"
              checked={showLastSeen}
              onChange={(e) => setShowLastSeen(e.target.checked)}
            />
            Show Online & Last Seen status
          </label>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>Profile Visibility:</span>
            {["everyone", "contacts", "nobody"].map((vis) => (
              <button
                key={vis}
                type="button"
                className={`chip ${profileVisibility === vis ? "active" : ""}`}
                onClick={() => setProfileVisibility(vis)}
              >
                {vis}
              </button>
            ))}
          </div>
        </div>

        <button type="submit" className="btn btn-primary" style={{ alignSelf: "flex-start" }} disabled={savingProfile}>
          <Save size={16} /> {savingProfile ? "Saving..." : "Save Profile Changes"}
        </button>
      </form>

      {/* Appearance & Chat Preferences */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: "1rem" }}>Appearance & Messaging Preferences</h3>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.84rem", color: "var(--text-muted)" }}>Theme:</span>
          {["SYSTEM", "LIGHT", "DARK"].map((mode) => (
            <button
              key={mode}
              type="button"
              className={`chip ${prefs.themeMode === mode ? "active" : ""}`}
              onClick={() => onUpdatePrefs({ ...prefs, themeMode: mode })}
            >
              {mode}
            </button>
          ))}
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem" }}>
          <input
            type="checkbox"
            checked={Boolean(prefs.enterToSend)}
            onChange={(e) => onUpdatePrefs({ ...prefs, enterToSend: e.target.checked })}
          />
          Press Enter to send messages
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem" }}>
          <input
            type="checkbox"
            checked={Boolean(prefs.mediaAutoDownload)}
            onChange={(e) => onUpdatePrefs({ ...prefs, mediaAutoDownload: e.target.checked })}
          />
          Auto-load media previews
        </label>
      </div>

      {/* Notifications & Read Receipts */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: "1rem" }}>Notifications & Read Receipts</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleRequestBrowserNotifications}>
            <Bell size={15} /> Browser Alerts: {notifPermission}
          </button>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem" }}>
          <input
            type="checkbox"
            checked={privateInfo?.readReceipts !== false}
            onChange={(e) => handlePrivateToggle("readReceipts", e.target.checked)}
          />
          Send read receipts (blue checkmarks)
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem" }}>
          <input
            type="checkbox"
            checked={privateInfo?.notifyMessages !== false}
            onChange={(e) => handlePrivateToggle("notifyMessages", e.target.checked)}
          />
          Direct message notifications
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem" }}>
          <input
            type="checkbox"
            checked={privateInfo?.notifyGroups !== false}
            onChange={(e) => handlePrivateToggle("notifyGroups", e.target.checked)}
          />
          Group message notifications
        </label>
      </div>

      {/* Blocked Accounts */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h3 style={{ margin: 0, fontSize: "1rem" }}>Blocked Accounts ({blockedUsers.length})</h3>
        {blockedUsers.length === 0 ? (
          <div style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>You have not blocked any users.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {blockedUsers.map((b) => (
              <div
                key={b.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 12px",
                  borderRadius: 12,
                  background: "var(--surface-variant)",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>{b.blockedName || "User"}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    {b.blockedUsername ? `@${b.blockedUsername}` : b.blockedUid}
                  </div>
                </div>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={async () => {
                    await unblockUser(db, me.userId, b.blockedUid || b.id);
                    onToast?.("User unblocked.");
                  }}
                >
                  <UserX size={14} /> Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Firebase Connection & About */}
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <CheckCircle2 size={20} color="var(--emerald)" />
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>
              Firebase Connected ({firebaseInfo?.config?.projectId})
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              Database: {firebaseInfo?.databaseId} · Source: {firebaseInfo?.config?.source}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-secondary btn-sm" onClick={onOpenFirebaseSetup}>
            <Database size={15} /> Firebase Config
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => setShowAbout(true)}>
            <Info size={15} /> About & Privacy
          </button>
        </div>
      </div>

      {/* Notifications Inbox Modal */}
      {showInbox && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Notifications Inbox</h3>
              <button className="icon-btn" onClick={() => setShowInbox(false)}>
                <X size={18} />
              </button>
            </div>
            {notifications.length === 0 ? (
              <div style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>No notifications yet.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className="card-subtle"
                    style={{
                      cursor: "pointer",
                      opacity: n.read ? 0.65 : 1,
                      borderLeft: n.read ? "none" : "4px solid var(--emerald)",
                    }}
                    onClick={() => markNotificationRead(db, me.userId, n.id)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong style={{ fontSize: "0.88rem" }}>{n.title}</strong>
                      <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                        {formatRelative(n.createdAt)}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.83rem", marginTop: 3 }}>{n.body}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* About Modal */}
      {showAbout && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>About Hassan X Chat</h3>
              <button className="icon-btn" onClick={() => setShowAbout(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: "0.9rem", lineHeight: 1.5, color: "var(--text-muted)" }}>
              <strong>Hassan X Chat — Connect. Chat. Share.</strong> Built with Google Sign-In Only authentication,
              strict Firestore zero-trust Security Rules, private email isolation under <code>/users/&#123;uid&#125;/private/info</code>,
              real-time messaging, 24h status updates, groups, communities, broadcast channels, and an admin moderation portal.
            </p>
            <div style={{ textAlign: "right" }}>
              <button className="btn btn-primary btn-sm" onClick={() => setShowAbout(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
