const PREFS_KEY = "hassan_x_chat_web_prefs";

const DEFAULT_PREFS = {
  themeMode: "DARK", // SYSTEM | LIGHT | DARK
  enterToSend: true,
  mediaAutoDownload: true,
};

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(next) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveDarkTheme(themeMode) {
  if (themeMode === "DARK") return true;
  if (themeMode === "LIGHT") return false;
  return typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
}
