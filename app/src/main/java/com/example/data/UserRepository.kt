package com.example.data

import android.content.Context
import com.example.R
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

class UserRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth
) {
    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    companion object {
        const val BOOTSTRAP_ADMIN_EMAIL = "imranabdulshakoor00@gmail.com"
        private val USERNAME_REGEX = Regex("^[a-z0-9_]{3,24}$")
    }

    fun requireUserId(): String =
        auth.currentUser?.uid ?: throw IllegalStateException("User must be signed in with Google.")

    fun suggestUsernameFromEmailOrName(displayName: String?, email: String?): String {
        val base = (displayName ?: email?.substringBefore("@") ?: "hassanuser")
            .lowercase()
            .replace(Regex("[^a-z0-9_]"), "_")
            .replace(Regex("_+"), "_")
            .trim('_')
            .take(16)
            .ifBlank { "user" }
        val suffix = (100..999).random()
        val candidate = "${base}_$suffix"
        return if (candidate.length < 3) "user_$suffix" else candidate.take(24)
    }

    fun generateUsernameSuggestions(displayName: String?, email: String?): List<String> {
        val clean = (displayName ?: email?.substringBefore("@") ?: "hassan")
            .lowercase()
            .replace(Regex("[^a-z0-9]"), "")
            .take(12)
            .ifBlank { "member" }
        return listOf(
            "${clean}_${(10..99).random()}",
            "${clean}_x_${(100..999).random()}",
            "hx_${clean}".take(24),
            "${clean}_official".take(24)
        ).distinct().filter { USERNAME_REGEX.matches(it) }
    }

    suspend fun ensureUserProfileExists(): Result<UserProfile> {
        val currentUser = auth.currentUser
            ?: return Result.failure(IllegalStateException("Not authenticated"))
        val uid = currentUser.uid
        val userDocRef = db.collection("users").document(uid)
        val privateDocRef = userDocRef.collection("private").document("info")

        return try {
            val existing = userDocRef.get().await()
            if (existing.exists()) {
                val profile = existing.toObject(UserProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    ?: return Result.failure(IllegalStateException("Failed to decode user profile"))
                // Update online status safely (never touching accountStatus)
                if (profile.accountStatus == "active") {
                    try {
                        userDocRef.update(
                            mapOf(
                                "online" to true,
                                "lastSeenAt" to FieldValue.serverTimestamp(),
                                "updatedAt" to FieldValue.serverTimestamp()
                            )
                        ).await()
                    } catch (_: Exception) { }
                }
                return Result.success(profile)
            }

            // Pick an available username
            var chosenUsername = suggestUsernameFromEmailOrName(currentUser.displayName, currentUser.email)
            for (attempt in 0 until 5) {
                val snap = db.collection("usernames").document(chosenUsername).get().await()
                if (!snap.exists()) break
                chosenUsername = suggestUsernameFromEmailOrName(currentUser.displayName, currentUser.email)
            }

            val displayName = (currentUser.displayName?.takeIf { it.isNotBlank() }
                ?: currentUser.email?.substringBefore("@")
                ?: "Hassan X User").take(60)
            val photoUrl = currentUser.photoUrl?.toString()?.take(500) ?: ""

            val usernameRef = db.collection("usernames").document(chosenUsername)
            db.runTransaction { tx ->
                val unameSnap = tx.get(usernameRef)
                if (unameSnap.exists()) {
                    throw IllegalStateException("Username $chosenUsername was just claimed. Please retry.")
                }
                val profilePayload = mapOf(
                    "userId" to uid,
                    "username" to chosenUsername,
                    "displayName" to displayName,
                    "bio" to "Hey there! I am using Hassan X Chat.",
                    "photoUrl" to photoUrl,
                    "online" to true,
                    "showLastSeen" to true,
                    "profileVisibility" to "everyone",
                    "accountStatus" to "active",
                    "lastSeenAt" to FieldValue.serverTimestamp(),
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                tx.set(userDocRef, profilePayload)
                tx.set(
                    usernameRef,
                    mapOf(
                        "userId" to uid,
                        "username" to chosenUsername,
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()

            val privatePayload = mapOf(
                "userId" to uid,
                "email" to (currentUser.email ?: ""),
                "notifyMessages" to true,
                "notifyGroups" to true,
                "notifyChannels" to true,
                "notifyStatuses" to true,
                "readReceipts" to true,
                "language" to "English",
                "updatedAt" to FieldValue.serverTimestamp()
            )
            privateDocRef.set(privatePayload).await()

            val createdSnap = userDocRef.get().await()
            val createdProfile = createdSnap.toObject(UserProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                ?: UserProfile(userId = uid, username = chosenUsername, displayName = displayName, photoUrl = photoUrl, online = true)
            Result.success(createdProfile)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "users/$uid")
            Result.failure(e)
        }
    }

    fun observeMyProfile(uid: String): Flow<UserProfile?> =
        db.collection("users").document(uid)
            .snapshots()
            .map { it.toObject(UserProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }

    fun observeMyPrivateInfo(uid: String): Flow<UserPrivateInfo?> =
        db.collection("users").document(uid).collection("private").document("info")
            .snapshots()
            .map { it.toObject(UserPrivateInfo::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }

    fun observeBlockedUsers(uid: String): Flow<List<BlockedUser>> =
        db.collection("users").document(uid).collection("blockedUsers")
            .snapshots()
            .map { it.toObjects(BlockedUser::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }

    suspend fun setOnlineStatus(online: Boolean): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.success(Unit)
        return try {
            db.collection("users").document(uid).update(
                mapOf(
                    "online" to online,
                    "lastSeenAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "users/$uid")
            Result.failure(e)
        }
    }

    suspend fun isUsernameAvailable(username: String): Result<Boolean> {
        val clean = username.trim().lowercase()
        if (!USERNAME_REGEX.matches(clean)) {
            return Result.failure(IllegalArgumentException("Use 3–24 lowercase letters, numbers, or underscores"))
        }
        return try {
            val doc = db.collection("usernames").document(clean).get().await()
            val uid = auth.currentUser?.uid
            val available = !doc.exists() || doc.getString("userId") == uid
            Result.success(available)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, "usernames/$clean")
            Result.failure(e)
        }
    }

    suspend fun updateProfile(
        displayName: String,
        newUsername: String,
        bio: String,
        photoUrl: String?,
        showLastSeen: Boolean,
        profileVisibility: String
    ): Result<Unit> {
        val uid = requireUserId()
        val cleanName = displayName.trim().take(60)
        val cleanUsername = newUsername.trim().lowercase()
        val cleanBio = bio.trim().take(250)

        if (cleanName.isBlank()) return Result.failure(IllegalArgumentException("Display name cannot be empty"))
        if (!USERNAME_REGEX.matches(cleanUsername)) {
            return Result.failure(IllegalArgumentException("Username must be 3–24 chars (a-z, 0-9, _)"))
        }
        if (profileVisibility !in listOf("everyone", "contacts", "nobody")) {
            return Result.failure(IllegalArgumentException("Invalid visibility option"))
        }

        val userRef = db.collection("users").document(uid)
        return try {
            db.runTransaction { tx ->
                val userSnap = tx.get(userRef)
                val oldUsername = userSnap.getString("username") ?: ""
                if (oldUsername != cleanUsername) {
                    val newClaimRef = db.collection("usernames").document(cleanUsername)
                    val newClaimSnap = tx.get(newClaimRef)
                    if (newClaimSnap.exists() && newClaimSnap.getString("userId") != uid) {
                        throw IllegalStateException("Username @$cleanUsername is already taken")
                    }
                    if (oldUsername.isNotBlank()) {
                        tx.delete(db.collection("usernames").document(oldUsername))
                    }
                    tx.set(
                        newClaimRef,
                        mapOf(
                            "userId" to uid,
                            "username" to cleanUsername,
                            "createdAt" to FieldValue.serverTimestamp()
                        )
                    )
                }
                val updates = mutableMapOf<String, Any>(
                    "displayName" to cleanName,
                    "username" to cleanUsername,
                    "bio" to cleanBio,
                    "showLastSeen" to showLastSeen,
                    "profileVisibility" to profileVisibility,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (photoUrl != null) {
                    updates["photoUrl"] = photoUrl.take(280_000)
                }
                tx.update(userRef, updates)
            }.await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "users/$uid")
            Result.failure(e)
        }
    }

    suspend fun updatePrivateSettings(
        notifyMessages: Boolean,
        notifyGroups: Boolean,
        notifyChannels: Boolean,
        notifyStatuses: Boolean,
        readReceipts: Boolean,
        language: String
    ): Result<Unit> {
        val uid = requireUserId()
        val path = "users/$uid/private/info"
        return try {
            db.collection("users").document(uid).collection("private").document("info")
                .update(
                    mapOf(
                        "notifyMessages" to notifyMessages,
                        "notifyGroups" to notifyGroups,
                        "notifyChannels" to notifyChannels,
                        "notifyStatuses" to notifyStatuses,
                        "readReceipts" to readReceipts,
                        "language" to language.take(20),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun findUserByExactUsername(rawUsername: String): Result<UserProfile?> {
        val clean = rawUsername.trim().removePrefix("@").lowercase()
        if (!USERNAME_REGEX.matches(clean)) {
            return Result.failure(IllegalArgumentException("Enter a valid username (3–24 lowercase letters, digits, or _)"))
        }
        return try {
            val claimSnap = db.collection("usernames").document(clean).get().await()
            if (!claimSnap.exists()) return Result.success(null)
            val targetUid = claimSnap.getString("userId") ?: return Result.success(null)
            val profileSnap = db.collection("users").document(targetUid).get().await()
            val profile = profileSnap.toObject(UserProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
            Result.success(profile)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, "usernames/$clean")
            Result.failure(e)
        }
    }

    suspend fun getUserProfile(targetUid: String): UserProfile? {
        return try {
            db.collection("users").document(targetUid).get().await()
                .toObject(UserProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, "users/$targetUid")
            null
        }
    }

    suspend fun blockUser(target: UserProfile): Result<Unit> {
        val uid = requireUserId()
        val path = "users/$uid/blockedUsers/${target.userId}"
        return try {
            db.collection("users").document(uid)
                .collection("blockedUsers").document(target.userId)
                .set(
                    mapOf(
                        "blockedUid" to target.userId,
                        "blockedUsername" to target.username.take(30),
                        "blockedName" to target.displayName.take(60),
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun unblockUser(blockedUid: String): Result<Unit> {
        val uid = requireUserId()
        val path = "users/$uid/blockedUsers/$blockedUid"
        return try {
            db.collection("users").document(uid)
                .collection("blockedUsers").document(blockedUid)
                .delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    suspend fun submitReport(
        targetId: String,
        targetType: String,
        reason: String,
        details: String
    ): Result<Unit> {
        val uid = requireUserId()
        val docRef = db.collection("reports").document()
        return try {
            docRef.set(
                mapOf(
                    "reporterUid" to uid,
                    "targetId" to targetId.take(260),
                    "targetType" to targetType,
                    "reason" to reason.trim().take(100).ifBlank { "Inappropriate content" },
                    "details" to details.trim().take(500),
                    "status" to "pending",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun checkIsAdmin(): Boolean {
        val user = auth.currentUser ?: return false
        if (user.isEmailVerified && user.email == BOOTSTRAP_ADMIN_EMAIL) return true
        return try {
            val snap = db.collection("adminRoles").document(user.uid).get().await()
            snap.exists()
        } catch (_: Exception) {
            false
        }
    }
}
