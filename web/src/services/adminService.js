import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { toDate } from "../utils/timeFormatter.js";
import { DEFAULT_PLATFORM_CONFIG } from "./socialService.js";

function tsMs(ts) {
  return toDate(ts)?.getTime() || 0;
}

export function observeAllUsersAdmin(db, onData, onError) {
  return onSnapshot(
    collection(db, "users"),
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
      onData(rows);
    },
    onError
  );
}

export function observeReportsAdmin(db, onData, onError) {
  return onSnapshot(
    collection(db, "reports"),
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
      onData(rows);
    },
    onError
  );
}

export function observeAdminRoles(db, onData, onError) {
  return onSnapshot(
    collection(db, "adminRoles"),
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
      onData(rows);
    },
    onError
  );
}

export function observeAdminLogs(db, onData, onError) {
  return onSnapshot(
    collection(db, "adminLogs"),
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
      onData(rows);
    },
    onError
  );
}

export function observeAllChatsAdmin(db, onData, onError) {
  return onSnapshot(
    collection(db, "chats"),
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.lastMessageAt || b.updatedAt) - tsMs(a.lastMessageAt || a.updatedAt));
      onData(rows);
    },
    onError
  );
}

export function observeAllGroupsAdmin(db, onData, onError) {
  return onSnapshot(
    collection(db, "groups"),
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.updatedAt) - tsMs(a.updatedAt));
      onData(rows);
    },
    onError
  );
}

export function observeAllChannelsAdmin(db, onData, onError) {
  return onSnapshot(
    collection(db, "channels"),
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.followerCount || 0) - (a.followerCount || 0));
      onData(rows);
    },
    onError
  );
}

export async function fetchUserPrivateInfoAdmin(db, targetUid) {
  const snap = await getDoc(doc(db, "users", targetUid, "private", "info"));
  return snap.exists() ? snap.data() : null;
}

export async function fetchChatMessagesAdmin(db, chatId) {
  const snap = await getDocs(collection(db, "chats", chatId, "messages"));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => tsMs(a.createdAt) - tsMs(b.createdAt));
}

export async function fetchAdminStats(db) {
  const [usersSnap, chatsSnap, groupsSnap, channelsSnap, communitiesSnap, reportsSnap] = await Promise.all([
    getDocs(collection(db, "users")),
    getDocs(collection(db, "chats")),
    getDocs(collection(db, "groups")),
    getDocs(collection(db, "channels")),
    getDocs(collection(db, "communities")),
    getDocs(collection(db, "reports")),
  ]);
  const users = usersSnap.docs.map((d) => d.data());
  const reports = reportsSnap.docs.map((d) => d.data());
  return {
    totalUsers: users.length,
    activeUsers: users.filter((u) => u.accountStatus === "active").length,
    onlineUsers: users.filter((u) => u.online === true).length,
    bannedUsers: users.filter((u) => ["banned", "suspended", "disabled"].includes(u.accountStatus)).length,
    totalChats: chatsSnap.size,
    totalGroups: groupsSnap.size,
    totalChannels: channelsSnap.size,
    totalCommunities: communitiesSnap.size,
    pendingReports: reports.filter((r) => r.status === "pending").length,
  };
}

async function recordAdminAudit(db, { actorUid, actorName, action, targetId, targetType, details }) {
  try {
    await setDoc(doc(collection(db, "adminLogs")), {
      actorUid,
      actorName: (actorName || "Admin").slice(0, 60),
      action: action.slice(0, 80),
      targetId: String(targetId).slice(0, 260),
      targetType: targetType.slice(0, 40),
      details: details.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("Audit log error:", err?.message);
  }
}

export async function adminSetUserAccountStatus(db, actor, target, newStatus) {
  if (!["active", "suspended", "banned", "disabled"].includes(newStatus)) {
    throw new Error("Invalid status.");
  }
  await updateDoc(doc(db, "users", target.userId), {
    accountStatus: newStatus,
    updatedAt: serverTimestamp(),
  });
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: `SET_STATUS_${newStatus.toUpperCase()}`,
    targetId: target.userId,
    targetType: "user",
    details: `Changed @${target.username} status to ${newStatus}`,
  });
}

export async function adminDeleteUser(db, actor, target) {
  if (target.userId === actor.uid) {
    throw new Error("Cannot delete your own admin account.");
  }
  await deleteDoc(doc(db, "users", target.userId));
  try {
    await deleteDoc(doc(db, "users", target.userId, "private", "info"));
  } catch {
    // Ignore if absent
  }
  if (target.username) {
    try {
      await deleteDoc(doc(db, "usernames", target.username));
    } catch {
      // Ignore
    }
  }
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: "DELETE_USER",
    targetId: target.userId,
    targetType: "user",
    details: `Deleted user @${target.username}`,
  });
}

export async function adminDeleteChat(db, actor, chatId) {
  const msgsSnap = await getDocs(collection(db, "chats", chatId, "messages"));
  for (const m of msgsSnap.docs) {
    await deleteDoc(m.ref);
  }
  await deleteDoc(doc(db, "chats", chatId));
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: "DELETE_CHAT",
    targetId: chatId,
    targetType: "chat",
    details: `Deleted chat ${chatId} and ${msgsSnap.size} messages`,
  });
}

export async function adminDeleteChatMessage(db, actor, chatId, messageId) {
  await deleteDoc(doc(db, "chats", chatId, "messages", messageId));
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: "DELETE_CHAT_MESSAGE",
    targetId: `${chatId}/${messageId}`,
    targetType: "message",
    details: `Moderated/deleted message ${messageId} in chat ${chatId}`,
  });
}

export async function adminDeleteGroup(db, actor, group) {
  await deleteDoc(doc(db, "groups", group.id));
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: "DELETE_GROUP",
    targetId: group.id,
    targetType: "group",
    details: `Deleted group ${group.name}`,
  });
}

export async function adminDeleteChannel(db, actor, channel) {
  await deleteDoc(doc(db, "channels", channel.id));
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: "DELETE_CHANNEL",
    targetId: channel.id,
    targetType: "channel",
    details: `Deleted channel @${channel.handle}`,
  });
}

export async function adminResolveReport(db, actor, report, newStatus) {
  await updateDoc(doc(db, "reports", report.id), {
    status: newStatus,
    reviewedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: `RESOLVE_REPORT_${newStatus.toUpperCase()}`,
    targetId: report.id,
    targetType: report.targetType,
    details: `Marked report on ${report.targetId} as ${newStatus}`,
  });
}

export async function adminGrantRole(db, actor, { targetUid, targetEmail, role }) {
  if (!["super_admin", "moderator"].includes(role)) {
    throw new Error("Invalid role.");
  }
  await setDoc(doc(db, "adminRoles", targetUid), {
    userId: targetUid,
    email: (targetEmail || "").trim().slice(0, 200),
    role,
    grantedBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: "GRANT_ADMIN_ROLE",
    targetId: targetUid,
    targetType: "adminRole",
    details: `Granted ${role} to ${targetEmail || targetUid}`,
  });
}

export async function adminRevokeRole(db, actor, targetUid, targetEmail) {
  await deleteDoc(doc(db, "adminRoles", targetUid));
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: "REVOKE_ADMIN_ROLE",
    targetId: targetUid,
    targetType: "adminRole",
    details: `Revoked admin role for ${targetEmail || targetUid}`,
  });
}

export async function adminSavePlatformConfig(db, actor, config) {
  const payload = {
    ...DEFAULT_PLATFORM_CONFIG,
    ...config,
    announcementBanner: String(config.announcementBanner || "").trim().slice(0, 300),
    maxMessageLength: Math.min(2000, Math.max(100, Number(config.maxMessageLength) || 2000)),
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, "platformConfig", "settings"), payload);
  await recordAdminAudit(db, {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: "UPDATE_PLATFORM_SETTINGS",
    targetId: "platformConfig/settings",
    targetType: "platformConfig",
    details: `Maintenance=${payload.maintenanceMode}, Registrations=${payload.allowNewRegistrations}, MaxLen=${payload.maxMessageLength}`,
  });
}
