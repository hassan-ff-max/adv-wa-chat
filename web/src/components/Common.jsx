import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  DEFAULT_PROJECT_METADATA,
  clearStoredFirebaseConfig,
  getActiveFirebaseConfig,
  resetFirebaseServices,
  saveStoredFirebaseConfig,
  validateFirebaseConfig,
} from "../firebase/config";

export function UserAvatar({ name = "User", photoUrl = "", size = 44, online = false, ringColor = null }) {
  const initials = (name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "U";

  const hasImage = Boolean(photoUrl && (photoUrl.startsWith("http") || photoUrl.startsWith("data:image")));

  return (
    <div
      style={{
        position: "relative",
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: "50%",
        padding: ringColor ? 2 : 0,
        border: ringColor ? `2px solid ${ringColor}` : "none",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "50%",
          overflow: "hidden",
          background: "var(--emerald-container)",
          color: "var(--on-emerald-container)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 700,
          fontSize: Math.max(12, Math.round(size * 0.36)),
        }}
      >
        {hasImage ? (
          <img
            src={photoUrl}
            alt={name}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
            referrerPolicy="no-referrer"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>
      {online && (
        <span
          title="Online"
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            width: Math.max(10, Math.round(size * 0.26)),
            height: Math.max(10, Math.round(size * 0.26)),
            borderRadius: "50%",
            background: "var(--mint)",
            border: "2px solid var(--surface)",
          }}
        />
      )}
    </div>
  );
}

export function SmartMedia({ src, alt = "Media attachment", style = {}, onClick }) {
  if (!src) return null;
  return (
    <img
      src={src}
      alt={alt}
      onClick={onClick}
      style={{
        maxWidth: "100%",
        borderRadius: 12,
        display: "block",
        objectFit: "cover",
        cursor: onClick ? "pointer" : "default",
        ...style,
      }}
    />
  );
}

export function LoadingState({ message = "Loading..." }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 36,
        gap: 12,
        color: "var(--text-muted)",
      }}
    >
      <Loader2 size={28} className="spin" />
      <span style={{ fontSize: "0.92rem", fontWeight: 500 }}>{message}</span>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, subtitle, actionLabel, onAction }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "42px 20px",
        gap: 10,
        color: "var(--text-muted)",
      }}
    >
      {Icon && (
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: "50%",
            background: "var(--surface-variant)",
            color: "var(--emerald)",
            display: "grid",
            placeItems: "center",
          }}
        >
          <Icon size={26} />
        </div>
      )}
      <h3 style={{ margin: 0, color: "var(--text)", fontSize: "1.06rem" }}>{title}</h3>
      {subtitle && (
        <p style={{ margin: 0, maxWidth: 360, fontSize: "0.88rem", lineHeight: 1.45 }}>
          {subtitle}
        </p>
      )}
      {actionLabel && onAction && (
        <button className="btn btn-primary btn-sm" onClick={onAction} style={{ marginTop: 6 }}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div
      style={{
        background: "var(--danger-bg)",
        color: "var(--danger)",
        border: "1px solid rgba(239, 68, 68, 0.35)",
        borderRadius: 14,
        padding: "10px 14px",
        display: "flex",
        alignItems: "center",
        gap: 10,
        fontSize: "0.88rem",
      }}
    >
      <AlertCircle size={18} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1 }}>{message}</span>
      {onDismiss && (
        <button className="icon-btn" onClick={onDismiss} aria-label="Dismiss error">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export function Toast({ message }) {
  if (!message) return null;
  return <div className="toast">{message}</div>;
}

export function FirebaseSetupModal({ isOpen, onClose, onSaved, allowClose = true }) {
  const initial = getActiveFirebaseConfig();
  const [form, setForm] = useState({
    apiKey: initial.apiKey || "",
    authDomain: initial.authDomain || DEFAULT_PROJECT_METADATA.authDomain,
    projectId: initial.projectId || DEFAULT_PROJECT_METADATA.projectId,
    storageBucket: initial.storageBucket || DEFAULT_PROJECT_METADATA.storageBucket,
    messagingSenderId: initial.messagingSenderId || DEFAULT_PROJECT_METADATA.messagingSenderId,
    appId: initial.appId || "",
    measurementId: initial.measurementId || "",
    databaseId: initial.databaseId || DEFAULT_PROJECT_METADATA.databaseId,
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const check = validateFirebaseConfig(form);
    if (!check.valid) {
      setError(`Missing required field(s): ${check.missing.join(", ")}`);
      return;
    }
    setSaving(true);
    try {
      saveStoredFirebaseConfig(form);
      const res = await resetFirebaseServices();
      if (!res.ready) {
        setError(res.error || "Could not initialize Firebase with provided credentials.");
        return;
      }
      onSaved?.(res);
      onClose?.();
    } catch (err) {
      setError(err?.message || "Failed to connect Firebase.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    clearStoredFirebaseConfig();
    const res = await resetFirebaseServices();
    onSaved?.(res);
    setForm({
      apiKey: res.config?.apiKey || "",
      authDomain: res.config?.authDomain || DEFAULT_PROJECT_METADATA.authDomain,
      projectId: res.config?.projectId || DEFAULT_PROJECT_METADATA.projectId,
      storageBucket: res.config?.storageBucket || DEFAULT_PROJECT_METADATA.storageBucket,
      messagingSenderId: res.config?.messagingSenderId || DEFAULT_PROJECT_METADATA.messagingSenderId,
      appId: res.config?.appId || "",
      measurementId: res.config?.measurementId || "",
      databaseId: res.config?.databaseId || DEFAULT_PROJECT_METADATA.databaseId,
    });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 560 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Database size={22} color="var(--emerald)" />
            <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Firebase Web Configuration</h2>
          </div>
          {allowClose && (
            <button className="icon-btn" onClick={onClose} aria-label="Close modal">
              <X size={18} />
            </button>
          )}
        </div>

        <p style={{ margin: "8px 0 14px", color: "var(--text-muted)", fontSize: "0.86rem", lineHeight: 1.45 }}>
          Paste your Firebase Web App SDK credentials from Firebase Console → Project Settings → Your apps (Web)
          or configure <code>VITE_FIREBASE_*</code> environment variables in Vercel. Never paste service-account secrets here.
        </p>

        {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>
            API Key (required)
            <input
              className="input"
              value={form.apiKey}
              onChange={(e) => updateField("apiKey", e.target.value)}
              placeholder="AIzaSy..."
              required
            />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>
              Project ID (required)
              <input
                className="input"
                value={form.projectId}
                onChange={(e) => updateField("projectId", e.target.value)}
                required
              />
            </label>
            <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>
              Auth Domain (required)
              <input
                className="input"
                value={form.authDomain}
                onChange={(e) => updateField("authDomain", e.target.value)}
                required
              />
            </label>
          </div>
          <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>
            Web App ID (required)
            <input
              className="input"
              value={form.appId}
              onChange={(e) => updateField("appId", e.target.value)}
              placeholder="1:188580930755:web:..."
              required
            />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>
              Storage Bucket
              <input
                className="input"
                value={form.storageBucket}
                onChange={(e) => updateField("storageBucket", e.target.value)}
              />
            </label>
            <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>
              Messaging Sender ID
              <input
                className="input"
                value={form.messagingSenderId}
                onChange={(e) => updateField("messagingSenderId", e.target.value)}
              />
            </label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>
              Measurement ID (optional)
              <input
                className="input"
                value={form.measurementId}
                onChange={(e) => updateField("measurementId", e.target.value)}
                placeholder="G-..."
              />
            </label>
            <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>
              Firestore Database ID
              <input
                className="input"
                value={form.databaseId}
                onChange={(e) => updateField("databaseId", e.target.value)}
              />
            </label>
          </div>

          <div
            style={{
              background: "var(--surface-variant)",
              borderRadius: 12,
              padding: "10px 12px",
              fontSize: "0.8rem",
              display: "flex",
              alignItems: "center",
              gap: 8,
              color: "var(--text-muted)",
            }}
          >
            <ShieldCheck size={16} color="var(--emerald)" />
            <span>Active source: <strong>{initial.source}</strong>. Stored credentials apply only to this browser.</span>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 6 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleReset}>
              Clear Browser Config
            </button>
            <div style={{ display: "flex", gap: 8 }}>
              {allowClose && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                  Cancel
                </button>
              )}
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                <CheckCircle2 size={16} />
                {saving ? "Connecting..." : "Save & Connect"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
