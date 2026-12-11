import { initializeApp, getApps, deleteApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const STORAGE_KEY = "hassan_x_chat_firebase_config";

const ENV = (typeof import.meta !== "undefined" && import.meta.env) || {};

export const DEFAULT_PROJECT_METADATA = {
  authDomain: ENV.VITE_FIREBASE_AUTH_DOMAIN || "gen-lang-client-0841624802.firebaseapp.com",
  projectId: ENV.VITE_FIREBASE_PROJECT_ID || "gen-lang-client-0841624802",
  storageBucket: ENV.VITE_FIREBASE_STORAGE_BUCKET || "gen-lang-client-0841624802.firebasestorage.app",
  messagingSenderId: ENV.VITE_FIREBASE_MESSAGING_SENDER_ID || "188580930755",
  databaseId:
    ENV.VITE_FIREBASE_DATABASE_ID ||
    "ai-studio-android-hassanxc-083f85c6-f0ec-49de-b8c4-102f7d31a08c",
};

export function getEnvFirebaseConfig() {
  return {
    apiKey: (ENV.VITE_FIREBASE_API_KEY || "").trim(),
    authDomain: (ENV.VITE_FIREBASE_AUTH_DOMAIN || "").trim(),
    projectId: (ENV.VITE_FIREBASE_PROJECT_ID || "").trim(),
    storageBucket: (ENV.VITE_FIREBASE_STORAGE_BUCKET || "").trim(),
    messagingSenderId: (ENV.VITE_FIREBASE_MESSAGING_SENDER_ID || "").trim(),
    appId: (ENV.VITE_FIREBASE_APP_ID || "").trim(),
    measurementId: (ENV.VITE_FIREBASE_MEASUREMENT_ID || "").trim(),
    databaseId:
      (ENV.VITE_FIREBASE_DATABASE_ID || "").trim() ||
      DEFAULT_PROJECT_METADATA.databaseId,
  };
}

export function getStoredFirebaseConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getActiveFirebaseConfig() {
  const env = getEnvFirebaseConfig();
  if (env.apiKey && env.projectId && env.appId && env.authDomain) {
    return { ...env, source: "env" };
  }
  const stored = getStoredFirebaseConfig();
  if (stored && stored.apiKey && stored.projectId && stored.appId && stored.authDomain) {
    return {
      ...DEFAULT_PROJECT_METADATA,
      ...stored,
      source: "localStorage",
    };
  }
  return {
    ...DEFAULT_PROJECT_METADATA,
    ...env,
    ...(stored || {}),
    source: "unconfigured",
  };
}

export function validateFirebaseConfig(cfg) {
  const missing = [];
  if (!cfg?.apiKey?.trim()) missing.push("apiKey");
  if (!cfg?.authDomain?.trim()) missing.push("authDomain");
  if (!cfg?.projectId?.trim()) missing.push("projectId");
  if (!cfg?.appId?.trim()) missing.push("appId");
  return {
    valid: missing.length === 0,
    missing,
  };
}

export function saveStoredFirebaseConfig(cfg) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

export function clearStoredFirebaseConfig() {
  localStorage.removeItem(STORAGE_KEY);
}

let cached = null;

export function initFirebaseServices(forceReinit = false) {
  if (cached && !forceReinit) return cached;

  const cfg = getActiveFirebaseConfig();
  const check = validateFirebaseConfig(cfg);
  if (!check.valid) {
    return {
      ready: false,
      error: `Missing required Firebase Web SDK field(s): ${check.missing.join(", ")}`,
      config: cfg,
    };
  }

  try {
    const firebaseOptions = {
      apiKey: cfg.apiKey.trim(),
      authDomain: cfg.authDomain.trim(),
      projectId: cfg.projectId.trim(),
      storageBucket: cfg.storageBucket?.trim() || undefined,
      messagingSenderId: cfg.messagingSenderId?.trim() || undefined,
      appId: cfg.appId.trim(),
      measurementId: cfg.measurementId?.trim() || undefined,
    };

    const existing = getApps().find((a) => a.name === "[DEFAULT]");
    let app;
    if (existing && forceReinit) {
      // Caller handles async deleteApp if needed; initialize a named app fallback
      app = initializeApp(firebaseOptions, `hassanx_${Date.now()}`);
    } else {
      app = existing || initializeApp(firebaseOptions);
    }

    const auth = getAuth(app);
    const dbId = cfg.databaseId?.trim() || "(default)";
    const db = dbId === "(default)" ? getFirestore(app) : getFirestore(app, dbId);
    const googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: "select_account" });

    cached = {
      ready: true,
      app,
      auth,
      db,
      googleProvider,
      config: cfg,
      databaseId: dbId,
    };
    return cached;
  } catch (err) {
    return {
      ready: false,
      error: err?.message || "Failed to initialize Firebase Web SDK.",
      config: cfg,
    };
  }
}

export async function resetFirebaseServices() {
  cached = null;
  for (const app of getApps()) {
    try {
      await deleteApp(app);
    } catch {
      // ignore cleanup error
    }
  }
  return initFirebaseServices(false);
}
