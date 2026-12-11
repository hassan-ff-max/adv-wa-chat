const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";
const ADMIN_UID = "admin_hassan";
const BOOTSTRAP_EMAIL = "imranabdulshakoor00@gmail.com";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

function nowPast() {
  return new Date(Date.now() - 2000);
}

test("Unauthenticated requests are denied across all collections", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("chats").get());
  await assertFails(unauthDb.collection("statuses").where("active", "==", true).get());
  await assertFails(unauthDb.collection("channels").where("visibility", "==", "public").get());
  await assertFails(unauthDb.collection("adminRoles").get());
});

test("User profile creation, PII isolation, username claim, and anti-escalation", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID, { email: "alice@example.com", email_verified: true }).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID, { email: "bob@example.com", email_verified: true }).firestore();
  const ts = nowPast();

  // Alice creates her public profile and private PII info
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      username: "alice_chat",
      displayName: "Alice",
      bio: "Hello!",
      online: true,
      showLastSeen: true,
      profileVisibility: "everyone",
      accountStatus: "active",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("private").doc("info").set({
      userId: ALICE_UID,
      email: "alice@example.com",
      notifyMessages: true,
      notifyGroups: true,
      notifyChannels: true,
      notifyStatuses: true,
      readReceipts: true,
      language: "en",
      updatedAt: ts,
    })
  );

  // Alice claims unique username
  await assertSucceeds(
    aliceDb.collection("usernames").doc("alice_chat").set({
      userId: ALICE_UID,
      username: "alice_chat",
      createdAt: ts,
    })
  );

  // Bob can read Alice's public profile & lookup exact username, but CANNOT read Alice's private PII email
  await assertSucceeds(bobDb.collection("users").doc(ALICE_UID).get());
  await assertSucceeds(bobDb.collection("usernames").doc("alice_chat").get());
  await assertFails(bobDb.collection("usernames").get()); // list forbidden
  await assertFails(bobDb.collection("users").doc(ALICE_UID).collection("private").doc("info").get());

  // Alice CANNOT ban/unban herself or change accountStatus or inject ghost fields
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      accountStatus: "banned",
      updatedAt: nowPast(),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      username: "alice2",
      displayName: "Alice",
      online: true,
      showLastSeen: true,
      profileVisibility: "everyone",
      accountStatus: "active",
      isVerified: true, // ghost field
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Normal user CANNOT self-promote to admin
  await assertFails(
    aliceDb.collection("adminRoles").doc(ALICE_UID).set({
      userId: ALICE_UID,
      email: "alice@example.com",
      role: "super_admin",
      grantedBy: ALICE_UID,
      createdAt: ts,
      updatedAt: ts,
    })
  );
});

test("Private chat & message membership isolation + partial updates", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const charlieDb = testEnv.authenticatedContext("charlie_789").firestore();
  const ts = nowPast();
  const chatId = `${ALICE_UID}_${BOB_UID}`;

  await assertSucceeds(
    aliceDb.collection("chats").doc(chatId).set({
      memberUids: [ALICE_UID, BOB_UID],
      memberNames: { [ALICE_UID]: "Alice", [BOB_UID]: "Bob" },
      lastMessageText: "Hi Bob!",
      lastMessageSenderId: ALICE_UID,
      lastMessageAt: ts,
      unreadCounts: { [ALICE_UID]: 0, [BOB_UID]: 1 },
      typingUids: [],
      archivedBy: [],
      mutedBy: [],
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertSucceeds(
    aliceDb.collection("chats").doc(chatId).collection("messages").doc("msg_1").set({
      chatId,
      senderId: ALICE_UID,
      senderName: "Alice",
      memberUids: [ALICE_UID, BOB_UID],
      type: "text",
      text: "Hi Bob!",
      forwarded: false,
      edited: false,
      deletedForEveryone: false,
      deletedForUids: [],
      readByUids: [ALICE_UID],
      reactions: {},
      pinned: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Aligned queries succeed for Alice & Bob
  await assertSucceeds(aliceDb.collection("chats").where("memberUids", "array-contains", ALICE_UID).get());
  await assertSucceeds(
    bobDb.collection("chats").doc(chatId).collection("messages").where("memberUids", "array-contains", BOB_UID).get()
  );

  // Bob can react / mark read, but CANNOT edit Alice's text
  await assertSucceeds(
    bobDb.collection("chats").doc(chatId).collection("messages").doc("msg_1").update({
      readByUids: [ALICE_UID, BOB_UID],
      reactions: { [BOB_UID]: "👍" },
      updatedAt: nowPast(),
    })
  );
  await assertFails(
    bobDb.collection("chats").doc(chatId).collection("messages").doc("msg_1").update({
      text: "Tampered",
      updatedAt: nowPast(),
    })
  );

  // Charlie cannot read or write to Alice-Bob chat
  await assertFails(charlieDb.collection("chats").doc(chatId).get());
  await assertFails(charlieDb.collection("chats").doc(chatId).collection("messages").doc("msg_1").get());
  await assertFails(charlieDb.collection("chats").get()); // unfiltered list fails
});

test("Statuses, Groups, Channels, Communities, and Admin Security (with email_verified spoof test)", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const spoofAdminDb = testEnv.authenticatedContext("spoof_uid", {
    email: BOOTSTRAP_EMAIL,
    email_verified: false,
  }).firestore();
  const realAdminDb = testEnv.authenticatedContext(ADMIN_UID, {
    email: BOOTSTRAP_EMAIL,
    email_verified: true,
  }).firestore();
  const ts = nowPast();

  // Status creation & aligned list query
  await assertSucceeds(
    aliceDb.collection("statuses").doc("st_1").set({
      userId: ALICE_UID,
      username: "alice_chat",
      displayName: "Alice",
      type: "text",
      text: "Enjoying Hassan X Chat!",
      backgroundColorHex: "#0B3D2E",
      viewCount: 0,
      reactions: {},
      mutedByUids: [],
      active: true,
      expiresAtMs: Date.now() + 86400000,
      createdAt: ts,
    })
  );
  await assertSucceeds(bobDb.collection("statuses").where("active", "==", true).get());
  await assertFails(bobDb.collection("statuses").get()); // unfiltered list rejected

  // Public Channel creation & follower restriction on posts
  await assertSucceeds(
    aliceDb.collection("channels").doc("ch_1").set({
      name: "Tech Updates",
      handle: "tech_updates",
      description: "Daily news",
      ownerId: ALICE_UID,
      adminUids: [ALICE_UID],
      followerUids: [ALICE_UID],
      followerCount: 1,
      visibility: "public",
      allowFollowerPosts: false,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Follower Bob CANNOT publish in channel unless granted permission
  await assertFails(
    bobDb.collection("channelPosts").doc("post_1").set({
      channelId: "ch_1",
      authorId: BOB_UID,
      authorName: "Bob",
      channelVisibility: "public",
      allowedViewerUids: [],
      type: "text",
      text: "Unauthorized broadcast",
      viewCount: 0,
      reactions: {},
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Channel admin Alice CAN publish
  await assertSucceeds(
    aliceDb.collection("channelPosts").doc("post_1").set({
      channelId: "ch_1",
      authorId: ALICE_UID,
      authorName: "Alice",
      channelVisibility: "public",
      allowedViewerUids: [],
      type: "text",
      text: "Welcome to Tech Updates!",
      viewCount: 0,
      reactions: {},
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Email spoofing test: unverified bootstrap email MUST fail admin access
  await assertFails(spoofAdminDb.collection("users").get());
  await assertFails(spoofAdminDb.collection("adminLogs").get());

  // Verified bootstrap admin CAN list users, grant admin role, and write audit log
  await assertSucceeds(realAdminDb.collection("users").get());
  await assertSucceeds(
    realAdminDb.collection("adminRoles").doc(BOB_UID).set({
      userId: BOB_UID,
      email: "bob@example.com",
      role: "moderator",
      grantedBy: ADMIN_UID,
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertSucceeds(
    realAdminDb.collection("adminLogs").doc("log_1").set({
      actorUid: ADMIN_UID,
      actorName: "Hassan",
      action: "GRANT_ADMIN",
      targetId: BOB_UID,
      targetType: "user",
      details: "Granted moderator role",
      createdAt: ts,
    })
  );
  // Audit logs are immutable
  await assertFails(
    realAdminDb.collection("adminLogs").doc("log_1").update({ details: "Altered" })
  );

  // Platform config: normal user cannot write, admin can create/update, signed-in user can read
  const configPayload = {
    maintenanceMode: false,
    allowNewRegistrations: true,
    allowPublicChannels: true,
    allowStatusUpdates: true,
    announcementEnabled: true,
    announcementBanner: "Welcome to Hassan X Chat Web & Android!",
    maxMessageLength: 2000,
    updatedBy: ADMIN_UID,
    updatedAt: ts,
  };
  await assertFails(
    aliceDb.collection("platformConfig").doc("settings").set({
      ...configPayload,
      updatedBy: ALICE_UID,
    })
  );
  await assertSucceeds(
    realAdminDb.collection("platformConfig").doc("settings").set(configPayload)
  );
  await assertSucceeds(
    aliceDb.collection("platformConfig").doc("settings").get()
  );
});
