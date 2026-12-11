import React, { useState } from "react";
import {
  Ban,
  Database,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Shield,
  Users,
  Wrench,
} from "lucide-react";
import { ErrorBanner } from "./Common";

export function AuthScreen({
  onGoogleSignIn,
  onOpenSetup,
  onGoAdmin,
  firebaseReady,
  firebaseError,
  allowRegistrations = true,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleClick = async () => {
    setError("");
    setLoading(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(err?.message || "Google Sign-In failed. Check Authorized Domains in Firebase Auth.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="hero-card">
          <img src="/welcome-hero.jpg" alt="Hassan X Chat" className="hero-bg" />
          <div className="hero-overlay">
            <img src="/logo.jpg" alt="Hassan X Chat Logo" className="hero-logo" />
            <div>
              <h1 style={{ margin: 0, fontSize: "1.65rem", fontWeight: 800, color: "#fff" }}>
                Hassan X Chat
              </h1>
              <div style={{ color: "#25d366", fontWeight: 700, fontSize: "0.95rem" }}>
                Connect. Chat. Share.
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="feature-pill">
            <div className="feature-pill-icon">
              <MessageSquare size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>Real-Time Private & Group Messaging</div>
              <div style={{ color: "#9eb2bb", fontSize: "0.82rem" }}>
                Typing indicators, replies, edits, pins, reactions & read receipts
              </div>
            </div>
          </div>

          <div className="feature-pill">
            <div className="feature-pill-icon">
              <Megaphone size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>24-Hour Statuses, Communities & Channels</div>
              <div style={{ color: "#9eb2bb", fontSize: "0.82rem" }}>
                Share updates with view receipts and broadcast to followers
              </div>
            </div>
          </div>

          <div className="feature-pill">
            <div className="feature-pill-icon">
              <Lock size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>Google Sign-In Only & Private @Usernames</div>
              <div style={{ color: "#9eb2bb", fontSize: "0.82rem" }}>
                Discover people by unique @username without exposing email PII
              </div>
            </div>
          </div>
        </div>

        {(error || (!firebaseReady && firebaseError)) && (
          <ErrorBanner message={error || firebaseError} onDismiss={() => setError("")} />
        )}

        {!allowRegistrations && (
          <div
            style={{
              background: "rgba(245, 158, 11, 0.16)",
              border: "1px solid rgba(245, 158, 11, 0.45)",
              borderRadius: 14,
              padding: "10px 14px",
              fontSize: "0.84rem",
              color: "#fcd34d",
            }}
          >
            New registrations are currently paused by platform administrators. Existing accounts can still sign in.
          </div>
        )}

        <button
          className="btn"
          onClick={handleClick}
          disabled={loading || !firebaseReady}
          style={{
            background: "#ffffff",
            color: "#111b21",
            minHeight: 52,
            borderRadius: 16,
            fontWeight: 700,
            fontSize: "1rem",
          }}
        >
          <Users size={20} color="#008069" />
          {loading ? "Signing in with Google..." : "Continue with Google"}
        </button>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onOpenSetup}
            style={{ color: "#c9d6dc", borderColor: "#2a3942" }}
          >
            <Database size={15} />
            {firebaseReady ? "Firebase Config" : "Configure Firebase Credentials"}
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onGoAdmin}
            style={{ color: "#ffb020", borderColor: "rgba(255, 176, 32, 0.4)" }}
          >
            <Shield size={15} />
            Admin Portal
          </button>
        </div>

        <p style={{ margin: 0, textAlign: "center", fontSize: "0.78rem", color: "#8696a0" }}>
          Google authentication is the sole login method. By continuing you agree to Hassan X Chat safety guidelines.
        </p>
      </div>
    </div>
  );
}

export function BannedAccountScreen({ status = "banned", onSignOut }) {
  return (
    <div className="auth-page">
      <div className="modal-card" style={{ textAlign: "center", maxWidth: 440 }}>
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
          <Ban size={32} />
        </div>
        <h2 style={{ margin: "0 0 8px" }}>Account {status?.toUpperCase()}</h2>
        <p style={{ margin: "0 0 20px", color: "var(--text-muted)", fontSize: "0.92rem", lineHeight: 1.5 }}>
          Your access to Hassan X Chat has been restricted by platform moderation. Contact support or an administrator if you believe this is an error.
        </p>
        <button className="btn btn-danger" onClick={onSignOut} style={{ width: "100%" }}>
          <LogOut size={18} />
          Sign Out
        </button>
      </div>
    </div>
  );
}

export function MaintenanceScreen({ onSignOut, onGoAdmin, isAdmin }) {
  return (
    <div className="auth-page">
      <div className="modal-card" style={{ textAlign: "center", maxWidth: 460 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: "50%",
            background: "rgba(245, 158, 11, 0.16)",
            color: "var(--warning)",
            display: "grid",
            placeItems: "center",
            margin: "0 auto 14px",
          }}
        >
          <Wrench size={30} />
        </div>
        <h2 style={{ margin: "0 0 8px" }}>Platform Under Maintenance</h2>
        <p style={{ margin: "0 0 20px", color: "var(--text-muted)", fontSize: "0.92rem", lineHeight: 1.5 }}>
          Hassan X Chat is temporarily in maintenance mode while administrators perform updates. Please check back shortly.
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          {isAdmin && (
            <button className="btn btn-primary" onClick={onGoAdmin}>
              <Shield size={17} />
              Open Admin Portal
            </button>
          )}
          <button className="btn btn-outline" onClick={onSignOut}>
            <LogOut size={17} />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
