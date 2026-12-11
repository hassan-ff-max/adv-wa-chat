import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

export const BOOTSTRAP_ADMIN_EMAIL = "imranabdulshakoor00@gmail.com";
export const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;

export function suggestUsernameFromEmailOrName(displayName, email) {
  const raw = displayName || (email ? email.split("@")[0] : "") || "hassanuser";
  const base =
    raw
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 16) || "user";
  const suffix = Math.floor(100 + Math.random() * 900);
  const candidate = `${base}_${suffix}`;
  return candidate.length < 3 ? `user_${suffix}` : candidate.slice(0, 24);
}

export function generateUsernameSuggestions(displayName, email) {
  const raw = displayName || (email ? email.split("@")[0] : "") || "hassan";
  const clean =
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 12) || "member";
  const list = [
    `${clean}_${Math.floor(10 + Math.random() * 90)}`,
    `${clean}_x_${Math.floor(100 + Math.random() * 900)}`,
    `hx_${clean}`.slice(0, 24),
    `${clean}_official`.slice(0, 24),
  ];
  return [...new Set(list)].filter((u) => USERNAME_REGEX.test(u));
}

export async function ensureUserProfileExists(db, auth) {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Not authenticated");
  const uid = currentUser.uid;
  const userDocRef = doc(db, "users", uid);
  const privateDocRef = doc(db, "users", uid, "private", "info");

  const existing = await getDoc(userDocRef);
  if (existing.exists()) {
    const profile = { id: existing.id, ...existing.data() };
    if (profile.accountStatus === "active") {
      try {
        await updateDoc(userDocRef, {
          online: true,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Best effort presence refresh
      }
    }
    return profile;
  }

  if (!existing.exists() && currentUser.email !== BOOTSTRAP_ADMIN_EMAIL) {
    try {
      const cfgSnap = await getDoc(doc(db, "platformConfig", "settings"));
      if (cfgSnap.exists() && cfgSnap.data()?.allowNewRegistrations === false) {
        throw new Error("New registrations are currently paused by platform administrators.");
      }
    } catch (err) {
      if (err?.message?.includes("paused")) throw err;
    }
  }

  let chosenUsername = suggestUsernameFromEmailOrName(
    currentUser.displayName,
    currentUser.email
  );
  for (let i = 0; i < 5; i += 1) {
    const snap = await getDoc(doc(db, "usernames", chosenUsername));
    if (!snap.exists()) break;
    chosenUsername = suggestUsernameFromEmailOrName(
      currentUser.displayName,
      currentUser.email
    );
  }

  const displayName = (
    (currentUser.displayName || "").trim() ||
    currentUser.email?.split("@")[0] ||
    "Hassan X User"
  ).slice(0, 60);
  const photoUrl = (currentUser.photoURL || "").slice(0, 500);
  const usernameRef = doc(db, "usernames", chosenUsername);

  await runTransaction(db, async (tx) => {
    const unameSnap = await tx.get(usernameRef);
    if (unameSnap.exists()) {
      throw new Error(`Username @${chosenUsername} was just claimed. Please retry.`);
    }
    tx.set(userDocRef, {
      userId: uid,
      username: chosenUsername,
      displayName,
      bio: "Hey there! I am using Hassan X Chat.",
      photoUrl,
      online: true,
      showLastSeen: true,
      profileVisibility: "everyone",
      accountStatus: "active",
      lastSeenAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    tx.set(usernameRef, {
      userId: uid,
      username: chosenUsername,
      createdAt: serverTimestamp(),
    });
  });

  await setDoc(privateDocRef, {
    userId: uid,
    email: currentUser.email || "",
    notifyMessages: true,
    notifyGroups: true,
    notifyChannels: true,
    notifyStatuses: true,
    readReceipts: true,
    language: "English",
    updatedAt: serverTimestamp(),
  });

  const createdSnap = await getDoc(userDocRef);
  return createdSnap.exists()
    ? { id: createdSnap.id, ...createdSnap.data() }
    : { userId: uid, username: chosenUsername, displayName, photoUrl, online: true, accountStatus: "active" };
}

export function observeMyProfile(db, uid, onData, onError) {
  return onSnapshot(
    doc(db, "users", uid),
    (snap) => onData(snap.exists() ? { id: snap.id, ...snap.data() } : null),
    onError
  );
}

export function observeMyPrivateInfo(db, uid, onData, onError) {
  return onSnapshot(
    doc(db, "users", uid, "private", "info"),
    (snap) => onData(snap.exists() ? { id: snap.id, ...snap.data() } : null),
    onError
  );
}

export function observeBlockedUsers(db, uid, onData, onError) {
  return onSnapshot(
    collection(db, "users", uid, "blockedUsers"),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  );
}

export async function setOnlineStatus(db, uid, online) {
  if (!uid) return;
  try {
    await updateDoc(doc(db, "users", uid), {
      online: Boolean(online),
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore best-effort presence update errors on disconnect
  }
}

export async function isUsernameAvailable(db, auth, username) {
  const clean = (username || "").trim().toLowerCase();
  if (!USERNAME_REGEX.test(clean)) {
    throw new Error("Use 3–24 lowercase letters, numbers, or underscores.");
  }
  const snap = await getDoc(doc(db, "usernames", clean));
  const uid = auth.currentUser?.uid;
  return !snap.exists() || snap.data()?.userId === uid;
}

export async function updateProfile(
  db,
  auth,
  { displayName, newUsername, bio, photoUrl, showLastSeen, profileVisibility }
) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Must be signed in.");
  const cleanName = (displayName || "").trim().slice(0, 60);
  const cleanUsername = (newUsername || "").trim().toLowerCase();
  const cleanBio = (bio || "").trim().slice(0, 250);

  if (!cleanName) throw new Error("Display name cannot be empty.");
  if (!USERNAME_REGEX.test(cleanUsername)) {
    throw new Error("Username must be 3–24 chars (a-z, 0-9, _).");
  }
  if (!["everyone", "contacts", "nobody"].includes(profileVisibility)) {
    throw new Error("Invalid visibility option.");
  }

  const userRef = doc(db, "users", uid);
  await runTransaction(db, async (tx) => {
    const userSnap = await tx.get(userRef);
    const oldUsername = userSnap.data()?.username || "";
    if (oldUsername !== cleanUsername) {
      const newClaimRef = doc(db, "usernames", cleanUsername);
      const newClaimSnap = await tx.get(newClaimRef);
      if (newClaimSnap.exists() && newClaimSnap.data()?.userId !== uid) {
        throw new Error(`Username @${cleanUsername} is already taken.`);
      }
      if (oldUsername) {
        tx.delete(doc(db, "usernames", oldUsername));
      }
      tx.set(newClaimRef, {
        userId: uid,
        username: cleanUsername,
        createdAt: serverTimestamp(),
      });
    }
    const updates = {
      displayName: cleanName,
      username: cleanUsername,
      bio: cleanBio,
      showLastSeen: Boolean(showLastSeen),
      profileVisibility,
      updatedAt: serverTimestamp(),
    };
    if (photoUrl !== null && photoUrl !== undefined) {
      updates.photoUrl = String(photoUrl).slice(0, 280000);
    }
    tx.update(userRef, updates);
  });
}

export async function updatePrivateSettings(
  db,
  uid,
  { notifyMessages, notifyGroups, notifyChannels, notifyStatuses, readReceipts, language }
) {
  await updateDoc(doc(db, "users", uid, "private", "info"), {
    notifyMessages: Boolean(notifyMessages),
    notifyGroups: Boolean(notifyGroups),
    notifyChannels: Boolean(notifyChannels),
    notifyStatuses: Boolean(notifyStatuses),
    readReceipts: Boolean(readReceipts),
    language: (language || "English").slice(0, 20),
    updatedAt: serverTimestamp(),
  });
}

export async function findUserByExactUsername(db, rawUsername) {
  const clean = (rawUsername || "").trim().replace(/^@/, "").toLowerCase();
  if (!USERNAME_REGEX.test(clean)) {
    throw new Error("Enter a valid username (3–24 lowercase letters, digits, or _).");
  }
  const claimSnap = await getDoc(doc(db, "usernames", clean));
  if (!claimSnap.exists()) return null;
  const targetUid = claimSnap.data()?.userId;
  if (!targetUid) return null;
  const profileSnap = await getDoc(doc(db, "users", targetUid));
  return profileSnap.exists() ? { id: profileSnap.id, ...profileSnap.data() } : null;
}

export async function getUserProfile(db, targetUid) {
  if (!targetUid) return null;
  try {
    const snap = await getDoc(doc(db, "users", targetUid));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch {
    return null;
  }
}

export async function blockUser(db, uid, target) {
  await setDoc(doc(db, "users", uid, "blockedUsers", target.userId), {
    blockedUid: target.userId,
    blockedUsername: (target.username || "").slice(0, 30),
    blockedName: (target.displayName || "User").slice(0, 60),
    createdAt: serverTimestamp(),
  });
}

export async function unblockUser(db, uid, blockedUid) {
  await deleteDoc(doc(db, "users", uid, "blockedUsers", blockedUid));
}

export async function submitReport(db, uid, { targetId, targetType, reason, details }) {
  const ref = doc(collection(db, "reports"));
  await setDoc(ref, {
    reporterUid: uid,
    targetId: String(targetId).slice(0, 260),
    targetType,
    reason: (reason || "").trim().slice(0, 100) || "Inappropriate content",
    details: (details || "").trim().slice(0, 500),
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function checkIsAdmin(db, user) {
  if (!user) return { isAdmin: false, role: null };
  if (user.emailVerified && user.email === BOOTSTRAP_ADMIN_EMAIL) {
    return { isAdmin: true, role: "super_admin (owner)" };
  }
  try {
    const snap = await getDoc(doc(db, "adminRoles", user.uid));
    if (snap.exists()) {
      return { isAdmin: true, role: snap.data()?.role || "moderator" };
    }
    return { isAdmin: false, role: null };
  } catch {
    return { isAdmin: false, role: null };
  }
}
