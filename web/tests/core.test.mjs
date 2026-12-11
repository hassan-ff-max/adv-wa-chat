import test from "node:test";
import assert from "node:assert/strict";
import { validateFirebaseConfig, DEFAULT_PROJECT_METADATA } from "../src/firebase/config.js";
import {
  USERNAME_REGEX,
  suggestUsernameFromEmailOrName,
  generateUsernameSuggestions,
} from "../src/services/userService.js";
import { deterministicChatId } from "../src/services/chatService.js";
import { formatRelative, formatShort, toDate } from "../src/utils/timeFormatter.js";
import { resolveDarkTheme } from "../src/utils/prefs.js";

test("validateFirebaseConfig detects missing required fields and passes complete config", () => {
  const incomplete = validateFirebaseConfig({ apiKey: "abc", projectId: "p1" });
  assert.equal(incomplete.valid, false);
  assert.deepEqual(incomplete.missing, ["authDomain", "appId"]);

  const valid = validateFirebaseConfig({
    apiKey: "AIzaTestKey",
    authDomain: DEFAULT_PROJECT_METADATA.authDomain,
    projectId: DEFAULT_PROJECT_METADATA.projectId,
    appId: "1:188580930755:web:abcdef123456",
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.missing, []);
});

test("username suggestions and validation match strict rules", () => {
  assert.equal(USERNAME_REGEX.test("hassan_01"), true);
  assert.equal(USERNAME_REGEX.test("Bad-Name!"), false);
  assert.equal(USERNAME_REGEX.test("ab"), false);

  const suggested = suggestUsernameFromEmailOrName("Hassan Ali!", "hassan@example.com");
  assert.equal(USERNAME_REGEX.test(suggested), true);

  const list = generateUsernameSuggestions("Hassan", "hassan@example.com");
  assert.ok(list.length >= 3);
  for (const item of list) {
    assert.equal(USERNAME_REGEX.test(item), true);
  }
});

test("deterministicChatId produces identical order-independent ID", () => {
  const a = deterministicChatId("uid_alpha", "uid_zeta");
  const b = deterministicChatId("uid_zeta", "uid_alpha");
  assert.equal(a, "uid_alpha_uid_zeta");
  assert.equal(a, b);
});

test("timeFormatter and theme preference helpers work accurately", () => {
  const now = new Date();
  assert.equal(toDate(now)?.getTime(), now.getTime());
  assert.equal(formatRelative(now.getTime()), "just now");
  assert.ok(formatShort(now).length > 0);
  assert.equal(resolveDarkTheme("DARK"), true);
  assert.equal(resolveDarkTheme("LIGHT"), false);
});
