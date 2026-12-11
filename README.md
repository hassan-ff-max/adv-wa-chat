# Hassan X Chat

**Tagline:** Connect. Chat. Share.  
**Platform:** Native Android (Kotlin + Jetpack Compose + Material 3)  
**Backend:** Firebase Authentication (Google Sign-In Only) & Cloud Firestore

## Features Implemented
- **Google Sign-In Only (Credential Manager):** Uses `GetSignInWithGoogleOption` and silent `GetGoogleIdOption` auto sign-in, with automatic first-login profile bootstrapping and unique `@username` assignment.
- **Unique Username System:** Transactional username claiming/renaming, availability check, username suggestions, and exact `@username` user search without exposing private email addresses.
- **Real-Time Private Chats:** Live 1:1 messaging, replies, reactions, edits (`edited` badge), forwarding, pinning, delete for me, delete for everyone (15-min policy), typing indicators, read receipts, unread counts, archive, mute, clear chat, photo & document attachments, and message search.
- **Updates / 24h Statuses:** Text statuses with color swatches, photo statuses via Android Photo Picker, viewer receipts, emoji reactions, mute, and direct status replies into private chat.
- **Groups & Communities:** Create groups, add members by `@username`, admin permissions, leave/delete group, plus Communities with announcement boards and linked groups.
- **Channels:** Public & private broadcast channels, discovery, follow/unfollow, reactions, view counters, and admin-only publishing controls.
- **Protected Admin Dashboard:** Restricted by `firestore.rules` to verified bootstrap owner (`imranabdulshakoor00@gmail.com`) and admins in `/adminRoles/{uid}`. Includes platform stats, user status moderation (ban/suspend/disable/activate/delete), moderation reports queue, admin role management, and immutable `/adminLogs`.

## Firebase Setup & Admin Bootstrap
- **Firebase Project ID:** `gen-lang-client-0841624802`
- **Firestore Database ID:** `ai-studio-android-hassanxc-083f85c6-f0ec-49de-b8c4-102f7d31a08c`
- **Package ID:** `com.aistudio.hassanxchat.vqrtxz`
- **First Admin Bootstrap:** Sign in with the verified Google account `imranabdulshakoor00@gmail.com` to unlock the Admin Control Center and grant additional `moderator` or `super_admin` roles in `/adminRoles`.

## Build & Verify
```bash
# Run Firestore security rules unit tests against the local emulator
FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" node --test firestore.test.js

# Compile Android Kotlin & build debug APK
./gradlew :app:assembleDebug
```
