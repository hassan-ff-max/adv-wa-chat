import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { toDate } from "../utils/timeFormatter.js";
import { findUserByExactUsername, USERNAME_REGEX } from "./userService.js";

function tsMs(ts) {
  return toDate(ts)?.getTime() || 0;
}

// ===================== STATUS / UPDATES =====================

export function observeActiveStatuses(db, uid, onData, onError) {
  const q = query(collection(db, "statuses"), where("active", "==", true));
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((s) => (s.expiresAtMs || 0) > now && !(s.mutedByUids || []).includes(uid))
        .sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
      onData(rows);
    },
    onError
  );
}

export function observeStatusViews(db, statusId, statusOwnerId, onData, onError) {
  const q = query(
    collection(db, "statuses", statusId, "statusViews"),
    where("statusOwnerId", "==", statusOwnerId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
      onData(rows);
    },
    onError
  );
}

export async function postStatus(db, me, { type, text = "", mediaUrl = null, backgroundColorHex = "#0B3D2E" }) {
  const cleanText = (text || "").trim().slice(0, 500);
  if (!cleanText && !mediaUrl) {
    throw new Error("Enter status text or pick a photo.");
  }
  const ref = doc(collection(db, "statuses"));
  const payload = {
    userId: me.userId,
    username: (me.username || "").slice(0, 30),
    displayName: (me.displayName || "User").slice(0, 60),
    userPhotoUrl: (me.photoUrl || "").slice(0, 280000),
    type,
    text: cleanText,
    backgroundColorHex: (backgroundColorHex || "#0B3D2E").slice(0, 16),
    viewCount: 0,
    reactions: {},
    mutedByUids: [],
    active: true,
    expiresAtMs: Date.now() + 86_400_000,
    createdAt: serverTimestamp(),
  };
  if (mediaUrl) payload.mediaUrl = String(mediaUrl).slice(0, 280000);
  await setDoc(ref, payload);
}

export async function recordStatusView(db, status, viewer) {
  if (!status?.id || !viewer?.userId || status.userId === viewer.userId) return;
  const viewRef = doc(db, "statuses", status.id, "statusViews", viewer.userId);
  const existing = await getDoc(viewRef);
  if (!existing.exists()) {
    const batch = writeBatch(db);
    batch.set(viewRef, {
      statusId: status.id,
      statusOwnerId: status.userId,
      viewerUid: viewer.userId,
      viewerName: (viewer.displayName || "User").slice(0, 60),
      viewerPhotoUrl: (viewer.photoUrl || "").slice(0, 280000),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, "statuses", status.id), {
      viewCount: increment(1),
    });
    await batch.commit();
  }
}

export async function reactToStatus(db, uid, status, emoji) {
  const next = { ...(status.reactions || {}), [uid]: emoji };
  await updateDoc(doc(db, "statuses", status.id), { reactions: next });
}

export async function muteStatus(db, uid, status) {
  await updateDoc(doc(db, "statuses", status.id), {
    mutedByUids: [...new Set([...(status.mutedByUids || []), uid])],
  });
}

export async function deleteStatus(db, statusId) {
  await deleteDoc(doc(db, "statuses", statusId));
}

// ===================== GROUPS =====================

export function observeMyGroups(db, uid, onData, onError) {
  const q = query(collection(db, "groups"), where("memberUids", "array-contains", uid));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.lastMessageAt || b.updatedAt) - tsMs(a.lastMessageAt || a.updatedAt));
      onData(rows);
    },
    onError
  );
}

export function observeGroup(db, groupId, onData, onError) {
  return onSnapshot(
    doc(db, "groups", groupId),
    (snap) => onData(snap.exists() ? { id: snap.id, ...snap.data() } : null),
    onError
  );
}

export function observeGroupMessages(db, groupId, uid, onData, onError) {
  const q = query(
    collection(db, "groups", groupId, "messages"),
    where("memberUids", "array-contains", uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (tsMs(a.createdAt) || Number.MAX_SAFE_INTEGER) - (tsMs(b.createdAt) || Number.MAX_SAFE_INTEGER));
      onData(rows);
    },
    onError
  );
}

export async function createGroup(db, me, { name, description = "", photoUrl = null, initialMemberUids = [], communityId = "" }) {
  const cleanName = (name || "").trim().slice(0, 60);
  if (!cleanName) throw new Error("Group name required.");
  const members = [...new Set([me.userId, ...initialMemberUids])];
  const ref = doc(collection(db, "groups"));
  const payload = {
    name: cleanName,
    description: (description || "").trim().slice(0, 300),
    ownerId: me.userId,
    adminUids: [me.userId],
    memberUids: members,
    memberCount: members.length,
    onlyAdminsCanMessage: false,
    lastMessageText: `${me.displayName} created this group`,
    lastMessageSenderName: (me.displayName || "Owner").slice(0, 60),
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (photoUrl) payload.photoUrl = String(photoUrl).slice(0, 280000);
  if (communityId) payload.communityId = communityId.slice(0, 128);
  await setDoc(ref, payload);
  return ref.id;
}

export async function sendGroupMessage(
  db,
  { group, uid, senderName, type = "text", text = "", mediaUrl = null, fileName = null, replyTo = null }
) {
  if (group.onlyAdminsCanMessage && !(group.adminUids || []).includes(uid)) {
    throw new Error("Only group admins can send messages.");
  }
  const cleanText = (text || "").trim().slice(0, 2000);
  if (!cleanText && !mediaUrl) throw new Error("Message cannot be empty.");

  const groupRef = doc(db, "groups", group.id);
  const msgRef = doc(collection(groupRef, "messages"));
  const preview = (
    type === "image"
      ? cleanText
        ? `📷 ${cleanText}`
        : "📷 Photo"
      : type === "document"
      ? `📎 ${fileName || "Document"}`
      : cleanText
  ).slice(0, 500);

  const payload = {
    groupId: group.id,
    senderId: uid,
    senderName: (senderName || "Member").slice(0, 60),
    memberUids: group.memberUids,
    type,
    text: cleanText,
    reactions: {},
    deletedForEveryone: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (mediaUrl) payload.mediaUrl = String(mediaUrl).slice(0, 280000);
  if (fileName) payload.fileName = String(fileName).slice(0, 150);
  if (replyTo?.id) payload.replyToMessageId = replyTo.id;
  if (replyTo?.text) payload.replyToText = replyTo.text.slice(0, 300);

  const batch = writeBatch(db);
  batch.set(msgRef, payload);
  batch.update(groupRef, {
    lastMessageText: preview,
    lastMessageSenderName: (senderName || "Member").slice(0, 60),
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function toggleGroupReaction(db, uid, groupId, msg, emoji) {
  const next = { ...(msg.reactions || {}) };
  if (next[uid] === emoji) delete next[uid];
  else next[uid] = emoji;
  await updateDoc(doc(db, "groups", groupId, "messages", msg.id), {
    reactions: next,
    updatedAt: serverTimestamp(),
  });
}

export async function addGroupMemberByUsername(db, uid, group, username) {
  if (!(group.adminUids || []).includes(uid)) {
    throw new Error("Only admins can add members.");
  }
  const found = await findUserByExactUsername(db, username);
  if (!found) throw new Error(`No user found with @${username}.`);
  const nextMembers = [...new Set([...(group.memberUids || []), found.userId])];
  await updateDoc(doc(db, "groups", group.id), {
    memberUids: nextMembers,
    memberCount: nextMembers.length,
    updatedAt: serverTimestamp(),
  });
}

export async function updateGroupSettings(db, uid, group, { name, description, onlyAdminsCanMessage }) {
  if (!(group.adminUids || []).includes(uid)) {
    throw new Error("Only group admins can update settings.");
  }
  await updateDoc(doc(db, "groups", group.id), {
    name: (name || "").trim().slice(0, 60),
    description: (description || "").trim().slice(0, 300),
    onlyAdminsCanMessage: Boolean(onlyAdminsCanMessage),
    updatedAt: serverTimestamp(),
  });
}

export async function removeOrLeaveGroup(db, uid, group, targetUid) {
  if (targetUid !== uid && !(group.adminUids || []).includes(uid)) {
    throw new Error("Only admins can remove other members.");
  }
  if (targetUid === group.ownerId) {
    throw new Error("Owner cannot leave without deleting the group.");
  }
  const nextMembers = (group.memberUids || []).filter((id) => id !== targetUid);
  const nextAdmins = (group.adminUids || []).filter((id) => id !== targetUid);
  await updateDoc(doc(db, "groups", group.id), {
    memberUids: nextMembers,
    adminUids: nextAdmins,
    memberCount: Math.max(1, nextMembers.length),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteGroup(db, uid, group) {
  if (group.ownerId !== uid) throw new Error("Only group owner can delete.");
  await deleteDoc(doc(db, "groups", group.id));
}

// ===================== CHANNELS =====================

export function observePublicChannels(db, onData, onError) {
  const q = query(collection(db, "channels"), where("visibility", "==", "public"));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.followerCount || 0) - (a.followerCount || 0));
      onData(rows);
    },
    onError
  );
}

export function observeFollowedChannels(db, uid, onData, onError) {
  const q = query(collection(db, "channels"), where("followerUids", "array-contains", uid));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.updatedAt) - tsMs(a.updatedAt));
      onData(rows);
    },
    onError
  );
}

export function observeChannel(db, channelId, onData, onError) {
  return onSnapshot(
    doc(db, "channels", channelId),
    (snap) => onData(snap.exists() ? { id: snap.id, ...snap.data() } : null),
    onError
  );
}

export function observeChannelPosts(db, channel, uid, onData, onError) {
  const q =
    channel.visibility === "public"
      ? query(
          collection(db, "channelPosts"),
          where("channelId", "==", channel.id),
          where("channelVisibility", "==", "public")
        )
      : query(
          collection(db, "channelPosts"),
          where("channelId", "==", channel.id),
          where("allowedViewerUids", "array-contains", uid)
        );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
      onData(rows);
    },
    onError
  );
}

export async function createChannel(
  db,
  uid,
  { name, handle, description = "", visibility = "public", allowFollowerPosts = false, photoUrl = null }
) {
  const cleanHandle = (handle || "").trim().replace(/^@/, "").toLowerCase();
  if (!USERNAME_REGEX.test(cleanHandle)) {
    throw new Error("Handle must be 3–24 lowercase letters, numbers, or _.");
  }
  const cleanName = (name || "").trim().slice(0, 60);
  if (!cleanName) throw new Error("Channel name required.");
  const ref = doc(collection(db, "channels"));
  const payload = {
    name: cleanName,
    handle: cleanHandle,
    description: (description || "").trim().slice(0, 400),
    ownerId: uid,
    adminUids: [uid],
    followerUids: [uid],
    followerCount: 1,
    visibility: visibility === "private" ? "private" : "public",
    allowFollowerPosts: Boolean(allowFollowerPosts),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (photoUrl) payload.photoUrl = String(photoUrl).slice(0, 280000);
  await setDoc(ref, payload);
  return ref.id;
}

export async function toggleFollowChannel(db, uid, channel) {
  const following = (channel.followerUids || []).includes(uid);
  const next = following
    ? (channel.followerUids || []).filter((id) => id !== uid)
    : [...new Set([...(channel.followerUids || []), uid])];
  await updateDoc(doc(db, "channels", channel.id), {
    followerUids: next,
    followerCount: next.length,
    updatedAt: serverTimestamp(),
  });
}

export async function publishChannelPost(db, uid, { channel, authorName, type = "text", text = "", mediaUrl = null }) {
  const canPublish = (channel.adminUids || []).includes(uid) || channel.allowFollowerPosts;
  if (!canPublish) throw new Error("Only channel admins can publish posts.");
  const cleanText = (text || "").trim().slice(0, 2000);
  if (!cleanText && !mediaUrl) throw new Error("Post cannot be empty.");

  const viewers = [...new Set([...(channel.adminUids || []), ...(channel.followerUids || [])])].slice(0, 500);
  const payload = {
    channelId: channel.id,
    authorId: uid,
    authorName: (authorName || "Channel").slice(0, 60),
    channelVisibility: channel.visibility,
    allowedViewerUids: viewers,
    type,
    text: cleanText,
    viewCount: 1,
    reactions: {},
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (mediaUrl) payload.mediaUrl = String(mediaUrl).slice(0, 280000);
  await setDoc(doc(collection(db, "channelPosts")), payload);
}

export async function reactToChannelPost(db, uid, post, emoji) {
  const next = { ...(post.reactions || {}) };
  if (next[uid] === emoji) delete next[uid];
  else next[uid] = emoji;
  await updateDoc(doc(db, "channelPosts", post.id), {
    reactions: next,
    viewCount: increment(1),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteChannelPost(db, postId) {
  await deleteDoc(doc(db, "channelPosts", postId));
}

// ===================== COMMUNITIES =====================

export function observePublicCommunities(db, onData, onError) {
  const q = query(collection(db, "communities"), where("visibility", "==", "public"));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.memberUids?.length || 0) - (a.memberUids?.length || 0));
      onData(rows);
    },
    onError
  );
}

export function observeMyCommunities(db, uid, onData, onError) {
  const q = query(collection(db, "communities"), where("memberUids", "array-contains", uid));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.updatedAt) - tsMs(a.updatedAt));
      onData(rows);
    },
    onError
  );
}

export async function createCommunity(db, uid, { name, description = "", announcement = "", visibility = "public" }) {
  const cleanName = (name || "").trim().slice(0, 60);
  if (!cleanName) throw new Error("Community name required.");
  const ref = doc(collection(db, "communities"));
  await setDoc(ref, {
    name: cleanName,
    description: (description || "").trim().slice(0, 400),
    ownerId: uid,
    adminUids: [uid],
    memberUids: [uid],
    groupIds: [],
    announcementText: (announcement || "").trim().slice(0, 500) || `Welcome to ${cleanName}!`,
    visibility: visibility === "private" ? "private" : "public",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function toggleJoinCommunity(db, uid, community) {
  if (uid === community.ownerId) {
    throw new Error("Community owner cannot leave.");
  }
  const joined = (community.memberUids || []).includes(uid);
  const next = joined
    ? (community.memberUids || []).filter((id) => id !== uid)
    : [...new Set([...(community.memberUids || []), uid])];
  await updateDoc(doc(db, "communities", community.id), {
    memberUids: next,
    updatedAt: serverTimestamp(),
  });
}

export async function postCommunityAnnouncement(db, uid, community, announcement) {
  if (!(community.adminUids || []).includes(uid)) {
    throw new Error("Only community admins can post announcements.");
  }
  await updateDoc(doc(db, "communities", community.id), {
    announcementText: (announcement || "").trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  });
}

export async function linkGroupToCommunity(db, uid, community, groupId) {
  if (!(community.adminUids || []).includes(uid)) {
    throw new Error("Only admins can link groups.");
  }
  const nextGroups = [...new Set([...(community.groupIds || []), groupId])].slice(0, 50);
  await updateDoc(doc(db, "communities", community.id), {
    groupIds: nextGroups,
    updatedAt: serverTimestamp(),
  });
}

// ===================== NOTIFICATIONS & PLATFORM CONFIG =====================

export function observeNotifications(db, uid, onData, onError) {
  return onSnapshot(
    collection(db, "users", uid, "notifications"),
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
      onData(rows);
    },
    onError
  );
}

export async function markNotificationRead(db, uid, notificationId) {
  await updateDoc(doc(db, "users", uid, "notifications", notificationId), { read: true });
}

export const DEFAULT_PLATFORM_CONFIG = {
  maintenanceMode: false,
  allowNewRegistrations: true,
  allowPublicChannels: true,
  allowStatusUpdates: true,
  announcementEnabled: false,
  announcementBanner: "",
  maxMessageLength: 2000,
};

export function observePlatformConfig(db, onData) {
  return onSnapshot(
    doc(db, "platformConfig", "settings"),
    (snap) => {
      if (snap.exists()) {
        onData({ ...DEFAULT_PLATFORM_CONFIG, ...snap.data() });
      } else {
        onData({ ...DEFAULT_PLATFORM_CONFIG });
      }
    },
    () => onData({ ...DEFAULT_PLATFORM_CONFIG })
  );
}
