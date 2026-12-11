import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Compass,
  Megaphone,
  MessageSquare,
  Moon,
  Radio,
  Shield,
  Sparkles,
  Sun,
} from "lucide-react";
import { initFirebaseServices } from "./firebase/config";
import {
  completeRedirectSignIn,
  signInWithGoogleOnly,
  signOutUser,
  subscribeAuthState,
} from "./services/authService";
import { observeMyChats } from "./services/chatService";
import {
  DEFAULT_PLATFORM_CONFIG,
  observeActiveStatuses,
  observeFollowedChannels,
  observeMyCommunities,
  observeMyGroups,
  observeNotifications,
  observePlatformConfig,
  observePublicChannels,
  observePublicCommunities,
} from "./services/socialService";
import {
  checkIsAdmin,
  ensureUserProfileExists,
  observeBlockedUsers,
  observeMyPrivateInfo,
  observeMyProfile,
  setOnlineStatus,
} from "./services/userService";
import { loadPrefs, resolveDarkTheme, savePrefs } from "./utils/prefs";
import { AdminPortal } from "./components/AdminPortal";
import { AuthScreen, BannedAccountScreen, MaintenanceScreen } from "./components/AuthScreen";
import { ChannelsView } from "./components/ChannelsView";
import { ChatsView } from "./components/ChatsView";
import { ErrorBanner, FirebaseSetupModal, LoadingState, Toast, UserAvatar } from "./components/Common";
import { CommunitiesView } from "./components/CommunitiesView";
import { DiscoverView } from "./components/DiscoverView";
import { ProfileSettingsView } from "./components/ProfileSettingsView";
import { UpdatesView } from "./components/UpdatesView";

const TABS = [
  { id: "chats", label: "Chats", icon: MessageSquare },
  { id: "updates", label: "Updates", icon: Sparkles },
  { id: "communities", label: "Communities", icon: Building2 },
  { id: "channels", label: "Channels", icon: Radio },
  { id: "discover", label: "Discover", icon: Compass },
];

export default function App() {
  const [routePath, setRoutePath] = useState(() =>
    typeof window !== "undefined" ? window.location.pathname : "/"
  );
  const [firebaseInfo, setFirebaseInfo] = useState(() => initFirebaseServices());
  const [showSetupModal, setShowSetupModal] = useState(false);

  const [authUser, setAuthUser] = useState(null);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [me, setMe] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [adminStatus, setAdminStatus] = useState({ checking: false, isAdmin: false, role: null });

  const [privateInfo, setPrivateInfo] = useState(null);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [chats, setChats] = useState([]);
  const [groups, setGroups] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [publicChannels, setPublicChannels] = useState([]);
  const [followedChannels, setFollowedChannels] = useState([]);
  const [publicCommunities, setPublicCommunities] = useState([]);
  const [myCommunities, setMyCommunities] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [platformConfig, setPlatformConfig] = useState(DEFAULT_PLATFORM_CONFIG);

  const [activeTab, setActiveTab] = useState("chats");
  const [showProfileScreen, setShowProfileScreen] = useState(false);
  const [selectedChatItem, setSelectedChatItem] = useState(null);
  const [selectedChannelId, setSelectedChannelId] = useState(null);

  const [prefs, setPrefs] = useState(() => loadPrefs());
  const [toastMsg, setToastMsg] = useState("");

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const t = setTimeout(() => setToastMsg(""), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const navigateTo = useCallback((path) => {
    if (typeof window !== "undefined" && window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
    setRoutePath(path);
  }, []);

  useEffect(() => {
    const onPop = () => setRoutePath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Theme management
  useEffect(() => {
    const apply = () => {
      const dark = resolveDarkTheme(prefs.themeMode);
      document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    };
    apply();
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener?.("change", apply);
    return () => mq?.removeEventListener?.("change", apply);
  }, [prefs.themeMode]);

  const updatePrefs = (next) => {
    setPrefs(next);
    savePrefs(next);
  };

  // Auth observer
  useEffect(() => {
    if (!firebaseInfo.ready) {
      setAuthInitialized(true);
      setAuthUser(null);
      return undefined;
    }
    const { auth } = firebaseInfo;
    completeRedirectSignIn(auth).catch(() => {});
    const unsub = subscribeAuthState(auth, (user) => {
      setAuthUser(user);
      setAuthInitialized(true);
    });
    return () => unsub();
  }, [firebaseInfo]);

  // Admin check & Profile bootstrap + Live Firestore subscriptions
  useEffect(() => {
    if (!firebaseInfo.ready || !authUser) {
      setMe(null);
      setPrivateInfo(null);
      setAdminStatus({ checking: false, isAdmin: false, role: null });
      return undefined;
    }

    const { db, auth } = firebaseInfo;
    let cancelled = false;
    setProfileLoading(true);
    setProfileError("");
    setAdminStatus({ checking: true, isAdmin: false, role: null });

    checkIsAdmin(db, authUser).then((res) => {
      if (!cancelled) setAdminStatus({ checking: false, ...res });
    });

    ensureUserProfileExists(db, auth)
      .then((profile) => {
        if (!cancelled) {
          setMe(profile);
          setProfileLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setProfileError(err?.message || "Failed to initialize user profile.");
          setProfileLoading(false);
        }
      });

    const uid = authUser.uid;
    const unsubs = [
      observePlatformConfig(db, setPlatformConfig),
      observeMyProfile(db, uid, (p) => {
        if (p) setMe(p);
      }),
      observeMyPrivateInfo(db, uid, setPrivateInfo),
      observeBlockedUsers(db, uid, setBlockedUsers),
      observeMyChats(db, uid, setChats),
      observeMyGroups(db, uid, setGroups),
      observeActiveStatuses(db, uid, setStatuses),
      observePublicChannels(db, setPublicChannels),
      observeFollowedChannels(db, uid, setFollowedChannels),
      observePublicCommunities(db, setPublicCommunities),
      observeMyCommunities(db, uid, setMyCommunities),
      observeNotifications(db, uid, setNotifications),
    ];

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [firebaseInfo, authUser]);

  // Browser presence lifecycle
  useEffect(() => {
    if (!firebaseInfo.ready || !me?.userId || me.accountStatus !== "active") return undefined;
    const { db } = firebaseInfo;
    const uid = me.userId;

    const handleVisibility = () => {
      setOnlineStatus(db, uid, document.visibilityState === "visible" && navigator.onLine);
    };
    const handleOffline = () => setOnlineStatus(db, uid, false);
    const handleOnline = () => setOnlineStatus(db, uid, document.visibilityState === "visible");

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("beforeunload", handleOffline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("beforeunload", handleOffline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [firebaseInfo, me?.userId, me?.accountStatus]);

  const handleGoogleSignIn = async () => {
    if (!firebaseInfo.ready) {
      setShowSetupModal(true);
      return;
    }
    await signInWithGoogleOnly(firebaseInfo.auth, firebaseInfo.googleProvider);
  };

  const handleSignOut = async () => {
    if (firebaseInfo.ready) {
      if (me?.userId) {
        await setOnlineStatus(firebaseInfo.db, me.userId, false);
      }
      await signOutUser(firebaseInfo.auth);
    }
    setSelectedChatItem(null);
    setShowProfileScreen(false);
    setMe(null);
  };

  const isAdminRoute = routePath.startsWith("/admin");

  // 1) Separate Admin Portal Route (/admin)
  if (isAdminRoute) {
    return (
      <>
        <AdminPortal
          db={firebaseInfo.db}
          authUser={authUser}
          firebaseReady={firebaseInfo.ready}
          firebaseError={firebaseInfo.error}
          adminStatus={adminStatus}
          platformConfig={platformConfig}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
          onBackToApp={() => navigateTo("/")}
          onOpenFirebaseSetup={() => setShowSetupModal(true)}
          onToast={showToast}
        />
        <FirebaseSetupModal
          isOpen={showSetupModal}
          onClose={() => setShowSetupModal(false)}
          onSaved={(res) => setFirebaseInfo(res)}
        />
        <Toast message={toastMsg} />
      </>
    );
  }

  // 2) Loading Auth / Profile
  if (!authInitialized || (authUser && profileLoading && !me)) {
    return (
      <div className="auth-page">
        <div className="modal-card" style={{ maxWidth: 400 }}>
          <LoadingState message="Connecting to Hassan X Chat..." />
        </div>
      </div>
    );
  }

  // 3) Unauthenticated -> AuthScreen
  if (!authUser) {
    return (
      <>
        <AuthScreen
          onGoogleSignIn={handleGoogleSignIn}
          onOpenSetup={() => setShowSetupModal(true)}
          onGoAdmin={() => navigateTo("/admin")}
          firebaseReady={firebaseInfo.ready}
          firebaseError={firebaseInfo.error}
          allowRegistrations={platformConfig.allowNewRegistrations !== false}
        />
        <FirebaseSetupModal
          isOpen={showSetupModal}
          onClose={() => setShowSetupModal(false)}
          onSaved={(res) => setFirebaseInfo(res)}
        />
        <Toast message={toastMsg} />
      </>
    );
  }

  // 4) Profile Error Fallback
  if (profileError && !me) {
    return (
      <div className="auth-page">
        <div className="modal-card" style={{ maxWidth: 460, display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0 }}>Account Initialization Issue</h2>
          <ErrorBanner message={profileError} />
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>
              Retry
            </button>
            <button className="btn btn-outline btn-sm" onClick={handleSignOut}>
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!me) return null;

  // 5) Banned / Suspended / Disabled Lockout
  if (me.accountStatus && me.accountStatus !== "active") {
    return <BannedAccountScreen status={me.accountStatus} onSignOut={handleSignOut} />;
  }

  // 6) Global Maintenance Mode Gate (for non-admins)
  if (platformConfig.maintenanceMode && !adminStatus.isAdmin) {
    return (
      <MaintenanceScreen
        onSignOut={handleSignOut}
        onGoAdmin={() => navigateTo("/admin")}
        isAdmin={adminStatus.isAdmin}
      />
    );
  }

  const totalUnreadChats = chats.reduce((acc, c) => acc + ((c.unreadCounts || {})[me.userId] || 0), 0);
  const darkActive = resolveDarkTheme(prefs.themeMode);

  const openChatById = (chatId) => {
    const found = chats.find((c) => c.id === chatId);
    setShowProfileScreen(false);
    setActiveTab("chats");
    setSelectedChatItem({
      type: "chat",
      id: chatId,
      data: found || { id: chatId, memberUids: [me.userId], memberNames: {}, unreadCounts: {} },
    });
  };

  const openGroupObj = (group) => {
    setShowProfileScreen(false);
    setActiveTab("chats");
    setSelectedChatItem({ type: "group", id: group.id, data: group });
  };

  const openChannelById = (channelId) => {
    setShowProfileScreen(false);
    setActiveTab("channels");
    setSelectedChannelId(channelId);
  };

  return (
    <div className="app-shell">
      {platformConfig.announcementEnabled && platformConfig.announcementBanner && (
        <div className="announcement-banner">
          <Megaphone size={15} />
          <span>{platformConfig.announcementBanner}</span>
        </div>
      )}

      <div className="app-body">
        {/* Desktop/Tablet Navigation Rail */}
        <aside className="nav-rail">
          <img
            src="/logo.jpg"
            alt="Hassan X Chat"
            style={{ width: 42, height: 42, borderRadius: 12, objectFit: "cover", marginBottom: 8 }}
          />
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = !showProfileScreen && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                className={`nav-rail-btn ${isActive ? "active" : ""}`}
                onClick={() => {
                  setShowProfileScreen(false);
                  setActiveTab(tab.id);
                }}
              >
                <Icon size={20} />
                <span>
                  {tab.label}
                  {tab.id === "chats" && totalUnreadChats > 0 ? ` (${totalUnreadChats})` : ""}
                </span>
              </button>
            );
          })}
        </aside>

        <div className="main-column">
          {/* App Top Bar */}
          <header className="topbar">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <img
                src="/logo.jpg"
                alt="Logo"
                style={{ width: 34, height: 34, borderRadius: 10, objectFit: "cover" }}
              />
              <div>
                <div className="brand-title" style={{ fontWeight: 800, fontSize: "1.06rem", lineHeight: 1.15 }}>
                  Hassan X Chat
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--emerald)", fontWeight: 600 }}>
                  @{me.username}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {adminStatus.isAdmin && (
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => navigateTo("/admin")}
                  style={{ borderColor: "var(--admin-gold)", color: "var(--admin-gold)" }}
                  title="Open Separate Admin Portal"
                >
                  <Shield size={15} /> Admin
                </button>
              )}

              <button
                className="icon-btn"
                title={darkActive ? "Switch to Light Mode" : "Switch to Dark Mode"}
                onClick={() => updatePrefs({ ...prefs, themeMode: darkActive ? "LIGHT" : "DARK" })}
                aria-label="Toggle theme"
              >
                {darkActive ? <Sun size={19} /> : <Moon size={19} />}
              </button>

              <button
                className="icon-btn"
                onClick={() => setShowProfileScreen((s) => !s)}
                title="Profile & Settings"
                aria-label="Profile and settings"
                style={{ padding: 2 }}
              >
                <UserAvatar name={me.displayName} photoUrl={me.photoUrl} size={36} online />
              </button>
            </div>
          </header>

          {/* Main Content Area */}
          <main className="content-area">
            {showProfileScreen ? (
              <ProfileSettingsView
                db={firebaseInfo.db}
                auth={firebaseInfo.auth}
                me={me}
                privateInfo={privateInfo}
                blockedUsers={blockedUsers}
                notifications={notifications}
                prefs={prefs}
                isAdmin={adminStatus.isAdmin}
                firebaseInfo={firebaseInfo}
                onUpdatePrefs={updatePrefs}
                onBack={() => setShowProfileScreen(false)}
                onOpenFirebaseSetup={() => setShowSetupModal(true)}
                onGoAdmin={() => navigateTo("/admin")}
                onSignOut={handleSignOut}
                onToast={showToast}
              />
            ) : activeTab === "chats" ? (
              <ChatsView
                db={firebaseInfo.db}
                me={me}
                chats={chats}
                groups={groups}
                allChatsForForward={chats}
                selectedItem={selectedChatItem}
                onSelectItem={setSelectedChatItem}
                onGoDiscover={() => setActiveTab("discover")}
                prefs={prefs}
                platformConfig={platformConfig}
                onToast={showToast}
              />
            ) : activeTab === "updates" ? (
              <UpdatesView
                db={firebaseInfo.db}
                me={me}
                statuses={statuses}
                platformConfig={platformConfig}
                onOpenChat={openChatById}
                onToast={showToast}
              />
            ) : activeTab === "communities" ? (
              <CommunitiesView
                db={firebaseInfo.db}
                me={me}
                myCommunities={myCommunities}
                publicCommunities={publicCommunities}
                myGroups={groups}
                onOpenGroup={openGroupObj}
                onToast={showToast}
              />
            ) : activeTab === "channels" ? (
              <ChannelsView
                db={firebaseInfo.db}
                me={me}
                followedChannels={followedChannels}
                publicChannels={publicChannels}
                selectedChannelId={selectedChannelId}
                onSelectChannelId={setSelectedChannelId}
                platformConfig={platformConfig}
                onToast={showToast}
              />
            ) : (
              <DiscoverView
                db={firebaseInfo.db}
                me={me}
                chats={chats}
                groups={groups}
                channels={[...followedChannels, ...publicChannels]}
                communities={[...myCommunities, ...publicCommunities]}
                onOpenChat={openChatById}
                onOpenGroup={openGroupObj}
                onOpenChannel={openChannelById}
                onGoCommunities={() => setActiveTab("communities")}
                onToast={showToast}
              />
            )}
          </main>

          {/* Mobile Bottom Navigation */}
          <nav className="bottom-nav">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = !showProfileScreen && activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  className={`bottom-nav-btn ${isActive ? "active" : ""}`}
                  onClick={() => {
                    setShowProfileScreen(false);
                    setActiveTab(tab.id);
                  }}
                >
                  <Icon size={20} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <FirebaseSetupModal
        isOpen={showSetupModal}
        onClose={() => setShowSetupModal(false)}
        onSaved={(res) => setFirebaseInfo(res)}
      />
      <Toast message={toastMsg} />
    </div>
  );
}
