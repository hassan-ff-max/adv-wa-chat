import {
  collection,
  doc,
  getDoc,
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

export function deterministicChatId(uidA, uidB) {
  return [uidA, uidB].sort().join("_");
}

function tsMs(ts) {
  return toDate(ts)?.getTime() || 0;
}

export function observeMyChats(db, uid, onData, onError) {
  const q = query(collection(db, "chats"), where("memberUids", "array-contains", uid));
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

export function observeChat(db, chatId, onData, onError) {
  return onSnapshot(
    doc(db, "chats", chatId),
    (snap) => onData(snap.exists() ? { id: snap.id, ...snap.data() } : null),
    onError
  );
}

export function observeMessages(db, chatId, uid, limitCount = 80, onData, onError) {
  const q = query(
    collection(db, "chats", chatId, "messages"),
    where("memberUids", "array-contains", uid),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((m) => !(m.deletedForUids || []).includes(uid))
        .sort((a, b) => (tsMs(a.createdAt) || Number.MAX_SAFE_INTEGER) - (tsMs(b.createdAt) || Number.MAX_SAFE_INTEGER));
      onData(rows);
    },
    onError
  );
}

export async function openOrCreateChat(db, me, other) {
  if (!other?.userId || other.userId === me.userId) {
    throw new Error("Choose another user to message.");
  }
  const chatId = deterministicChatId(me.userId, other.userId);
  const chatRef = doc(db, "chats", chatId);
  const snap = await getDoc(chatRef);
  if (!snap.exists()) {
    const sortedMembers = [me.userId, other.userId].sort();
    await setDoc(chatRef, {
      memberUids: sortedMembers,
      memberNames: {
        [me.userId]: me.displayName,
        [other.userId]: other.displayName,
      },
      memberPhotos: {
        [me.userId]: me.photoUrl || "",
        [other.userId]: other.photoUrl || "",
      },
      lastMessageText: "",
      lastMessageSenderId: "",
      unreadCounts: { [me.userId]: 0, [other.userId]: 0 },
      typingUids: [],
      archivedBy: [],
      mutedBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  return chatId;
}

export async function sendMessage(
  db,
  { chat, uid, senderName, type = "text", text = "", mediaUrl = null, fileName = null, replyTo = null, forwarded = false, maxMessageLength = 2000 }
) {
  const cleanText = (text || "").trim().slice(0, maxMessageLength);
  if (!cleanText && !mediaUrl) {
    throw new Error("Message cannot be empty.");
  }
  const chatRef = doc(db, "chats", chat.id);
  const msgRef = doc(collection(chatRef, "messages"));
  const otherUid = (chat.memberUids || []).find((m) => m !== uid) || uid;

  const payload = {
    chatId: chat.id,
    senderId: uid,
    senderName: (senderName || "User").slice(0, 60),
    memberUids: chat.memberUids,
    type,
    text: cleanText,
    forwarded: Boolean(forwarded),
    edited: false,
    deletedForEveryone: false,
    deletedForUids: [],
    readByUids: [uid],
    reactions: {},
    pinned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (mediaUrl) payload.mediaUrl = String(mediaUrl).slice(0, 280000);
  if (fileName) payload.fileName = String(fileName).slice(0, 150);
  if (replyTo?.id) payload.replyToMessageId = replyTo.id;
  if (replyTo?.text) payload.replyToText = replyTo.text.slice(0, 300);
  if (replyTo?.senderName) payload.replyToSender = replyTo.senderName.slice(0, 60);

  const preview = (
    type === "image"
      ? cleanText
        ? `📷 ${cleanText}`
        : "📷 Photo"
      : type === "document"
      ? `📎 ${fileName || "Document"}`
      : cleanText
  ).slice(0, 500);

  const newUnreads = { ...(chat.unreadCounts || {}) };
  newUnreads[uid] = 0;
  newUnreads[otherUid] = (newUnreads[otherUid] || 0) + 1;

  const batch = writeBatch(db);
  batch.set(msgRef, payload);
  batch.update(chatRef, {
    lastMessageText: preview,
    lastMessageSenderId: uid,
    lastMessageAt: serverTimestamp(),
    unreadCounts: newUnreads,
    typingUids: (chat.typingUids || []).filter((id) => id !== uid),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  if (otherUid !== uid) {
    try {
      await setDoc(doc(collection(db, "users", otherUid, "notifications")), {
        userId: otherUid,
        title: (senderName || "New message").slice(0, 100),
        body: preview.slice(0, 300),
        type: "message",
        targetId: chat.id,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Best-effort notification
    }
  }
}

export async function markChatRead(db, uid, chat, messages) {
  if (!chat?.id || !uid) return;
  const chatRef = doc(db, "chats", chat.id);
  const newUnreads = { ...(chat.unreadCounts || {}) };
  if ((newUnreads[uid] || 0) !== 0) {
    newUnreads[uid] = 0;
    await updateDoc(chatRef, {
      unreadCounts: newUnreads,
      updatedAt: serverTimestamp(),
    });
  }
  const unreadMsgs = messages
    .filter((m) => m.senderId !== uid && !(m.readByUids || []).includes(uid))
    .slice(-20);
  if (unreadMsgs.length > 0) {
    const batch = writeBatch(db);
    for (const m of unreadMsgs) {
      batch.update(doc(chatRef, "messages", m.id), {
        readByUids: [...new Set([...(m.readByUids || []), uid])],
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }
}

export async function setTyping(db, uid, chat, isTyping) {
  if (!uid || !chat?.id) return;
  const current = (chat.typingUids || []).includes(uid);
  if (current === isTyping) return;
  const next = isTyping
    ? [...new Set([...(chat.typingUids || []), uid])]
    : (chat.typingUids || []).filter((id) => id !== uid);
  try {
    await updateDoc(doc(db, "chats", chat.id), {
      typingUids: next,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore typing errors
  }
}

export async function editMessage(db, uid, chatId, message, newText) {
  if (message.senderId !== uid) throw new Error("Only sender can edit.");
  const clean = (newText || "").trim().slice(0, 2000);
  if (!clean) throw new Error("Message cannot be empty.");
  await updateDoc(doc(db, "chats", chatId, "messages", message.id), {
    text: clean,
    edited: true,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMessageForMe(db, uid, chatId, message) {
  await updateDoc(doc(db, "chats", chatId, "messages", message.id), {
    deletedForUids: [...new Set([...(message.deletedForUids || []), uid])],
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMessageForEveryone(db, uid, chatId, message) {
  if (message.senderId !== uid) throw new Error("Only sender can delete for everyone.");
  const createdMs = toDate(message.createdAt)?.getTime() || Date.now();
  if (Date.now() - createdMs > 15 * 60 * 1000) {
    throw new Error("Delete for everyone is only available within 15 minutes.");
  }
  await updateDoc(doc(db, "chats", chatId, "messages", message.id), {
    text: "This message was deleted",
    deletedForEveryone: true,
    updatedAt: serverTimestamp(),
  });
}

export async function toggleReaction(db, uid, chatId, message, emoji) {
  const next = { ...(message.reactions || {}) };
  if (next[uid] === emoji) delete next[uid];
  else next[uid] = emoji;
  await updateDoc(doc(db, "chats", chatId, "messages", message.id), {
    reactions: next,
    updatedAt: serverTimestamp(),
  });
}

export async function pinMessage(db, chatId, message) {
  const nextPinned = !message.pinned;
  const batch = writeBatch(db);
  batch.update(doc(db, "chats", chatId, "messages", message.id), {
    pinned: nextPinned,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, "chats", chatId), {
    pinnedMessageId: nextPinned ? message.id : "",
    pinnedMessageText: nextPinned ? (message.text || "").slice(0, 300) : "",
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function toggleArchive(db, uid, chat) {
  const archived = (chat.archivedBy || []).includes(uid);
  const next = archived
    ? (chat.archivedBy || []).filter((id) => id !== uid)
    : [...new Set([...(chat.archivedBy || []), uid])];
  await updateDoc(doc(db, "chats", chat.id), {
    archivedBy: next,
    updatedAt: serverTimestamp(),
  });
}

export async function toggleMute(db, uid, chat) {
  const muted = (chat.mutedBy || []).includes(uid);
  const next = muted
    ? (chat.mutedBy || []).filter((id) => id !== uid)
    : [...new Set([...(chat.mutedBy || []), uid])];
  await updateDoc(doc(db, "chats", chat.id), {
    mutedBy: next,
    updatedAt: serverTimestamp(),
  });
}

export async function clearChatForMe(db, uid, chatId, messages) {
  for (let i = 0; i < messages.length; i += 400) {
    const chunk = messages.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const msg of chunk) {
      batch.update(doc(db, "chats", chatId, "messages", msg.id), {
        deletedForUids: [...new Set([...(msg.deletedForUids || []), uid])],
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }
}
