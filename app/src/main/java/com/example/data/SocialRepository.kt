package com.example.data

import android.content.Context
import com.example.R
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

data class AdminOverviewStats(
    val totalUsers: Int = 0,
    val activeUsers: Int = 0,
    val bannedUsers: Int = 0,
    val totalChats: Int = 0,
    val totalGroups: Int = 0,
    val totalChannels: Int = 0,
    val pendingReports: Int = 0
)

class SocialRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth
) {
    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    private fun requireUserId(): String =
        auth.currentUser?.uid ?: throw IllegalStateException("User must be signed in.")

    // ===================== STATUS / UPDATES =====================

    fun observeActiveStatuses(uid: String): Flow<List<StatusUpdate>> =
        db.collection("statuses")
            .whereEqualTo("active", true)
            .snapshots()
            .map { snap ->
                val now = System.currentTimeMillis()
                snap.toObjects(StatusUpdate::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .filter { it.expiresAtMs > now && uid !in it.mutedByUids }
                    .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }

    fun observeStatusViews(statusId: String, statusOwnerId: String): Flow<List<StatusView>> =
        db.collection("statuses").document(statusId).collection("statusViews")
            .whereEqualTo("statusOwnerId", statusOwnerId)
            .snapshots()
            .map { snap ->
                snap.toObjects(StatusView::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }

    suspend fun postStatus(
        me: UserProfile,
        type: String,
        text: String,
        mediaUrl: String? = null,
        backgroundColorHex: String = "#0B3D2E"
    ): Result<Unit> {
        val uid = requireUserId()
        val cleanText = text.trim().take(500)
        if (cleanText.isBlank() && mediaUrl.isNullOrBlank()) {
            return Result.failure(IllegalArgumentException("Enter status text or pick a photo"))
        }
        val docRef = db.collection("statuses").document()
        return try {
            val payload = mapOf(
                "userId" to uid,
                "username" to me.username.take(30),
                "displayName" to me.displayName.take(60),
                "userPhotoUrl" to me.photoUrl.take(280_000),
                "type" to type,
                "text" to cleanText,
                "mediaUrl" to mediaUrl?.take(280_000),
                "backgroundColorHex" to backgroundColorHex.take(16),
                "viewCount" to 0L,
                "reactions" to emptyMap<String, String>(),
                "mutedByUids" to emptyList<String>(),
                "active" to true,
                "expiresAtMs" to (System.currentTimeMillis() + 86_400_000L),
                "createdAt" to FieldValue.serverTimestamp()
            ).filterValues { it != null }
            docRef.set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun recordStatusView(status: StatusUpdate, viewer: UserProfile): Result<Unit> {
        val uid = requireUserId()
        if (status.userId == uid) return Result.success(Unit)
        val viewRef = db.collection("statuses").document(status.id).collection("statusViews").document(uid)
        val statusRef = db.collection("statuses").document(status.id)
        return try {
            val existing = viewRef.get().await()
            if (!existing.exists()) {
                db.runBatch { batch ->
                    batch.set(
                        viewRef,
                        mapOf(
                            "statusId" to status.id,
                            "statusOwnerId" to status.userId,
                            "viewerUid" to uid,
                            "viewerName" to viewer.displayName.take(60),
                            "viewerPhotoUrl" to viewer.photoUrl.take(280_000),
                            "createdAt" to FieldValue.serverTimestamp()
                        )
                    )
                    batch.update(statusRef, "viewCount", FieldValue.increment(1L))
                }.await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, viewRef.path)
            Result.failure(e)
        }
    }

    suspend fun reactToStatus(status: StatusUpdate, emoji: String): Result<Unit> {
        val uid = requireUserId()
        val next = status.reactions.toMutableMap()
        next[uid] = emoji
        return try {
            db.collection("statuses").document(status.id).update("reactions", next).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "statuses/${status.id}")
            Result.failure(e)
        }
    }

    suspend fun muteStatus(status: StatusUpdate): Result<Unit> {
        val uid = requireUserId()
        return try {
            db.collection("statuses").document(status.id)
                .update("mutedByUids", (status.mutedByUids + uid).distinct()).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "statuses/${status.id}")
            Result.failure(e)
        }
    }

    suspend fun deleteStatus(statusId: String): Result<Unit> {
        requireUserId()
        return try {
            db.collection("statuses").document(statusId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "statuses/$statusId")
            Result.failure(e)
        }
    }

    // ===================== GROUPS =====================

    fun observeMyGroups(uid: String): Flow<List<GroupChat>> =
        db.collection("groups")
            .whereArrayContains("memberUids", uid)
            .snapshots()
            .map { snap ->
                snap.toObjects(GroupChat::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.lastMessageAt ?: it.updatedAt ?: Timestamp(0, 0) }
            }

    fun observeGroup(groupId: String): Flow<GroupChat?> =
        db.collection("groups").document(groupId)
            .snapshots()
            .map { it.toObject(GroupChat::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }

    fun observeGroupMessages(groupId: String, uid: String): Flow<List<GroupMessage>> =
        db.collection("groups").document(groupId).collection("messages")
            .whereArrayContains("memberUids", uid)
            .limit(100L)
            .snapshots()
            .map { snap ->
                snap.toObjects(GroupMessage::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedBy { it.createdAt ?: Timestamp(Long.MAX_VALUE, 0) }
            }

    suspend fun createGroup(
        me: UserProfile,
        name: String,
        description: String,
        photoUrl: String?,
        initialMemberUids: List<String>,
        communityId: String = ""
    ): Result<String> {
        val uid = requireUserId()
        val cleanName = name.trim().take(60)
        if (cleanName.isBlank()) return Result.failure(IllegalArgumentException("Group name required"))
        val members = (listOf(uid) + initialMemberUids).distinct()
        val docRef = db.collection("groups").document()
        return try {
            val payload = mapOf(
                "name" to cleanName,
                "description" to description.trim().take(300),
                "photoUrl" to photoUrl?.take(280_000),
                "ownerId" to uid,
                "adminUids" to listOf(uid),
                "memberUids" to members,
                "memberCount" to members.size.toLong(),
                "onlyAdminsCanMessage" to false,
                "communityId" to communityId.take(128).takeIf { it.isNotBlank() },
                "lastMessageText" to "${me.displayName} created this group",
                "lastMessageSenderName" to me.displayName.take(60),
                "lastMessageAt" to FieldValue.serverTimestamp(),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            ).filterValues { it != null }
            docRef.set(payload).await()
            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun sendGroupMessage(
        group: GroupChat,
        senderName: String,
        type: String = "text",
        text: String,
        mediaUrl: String? = null,
        fileName: String? = null,
        replyTo: GroupMessage? = null
    ): Result<Unit> {
        val uid = requireUserId()
        if (group.onlyAdminsCanMessage && uid !in group.adminUids) {
            return Result.failure(IllegalAccessException("Only group admins can send messages"))
        }
        val cleanText = text.trim().take(2000)
        if (cleanText.isBlank() && mediaUrl.isNullOrBlank()) {
            return Result.failure(IllegalArgumentException("Message cannot be empty"))
        }
        val groupRef = db.collection("groups").document(group.id)
        val msgRef = groupRef.collection("messages").document()
        val preview = when (type) {
            "image" -> if (cleanText.isBlank()) "📷 Photo" else "📷 $cleanText"
            "document" -> "📎 ${fileName ?: "Document"}"
            else -> cleanText
        }.take(500)
        return try {
            val payload = mapOf(
                "groupId" to group.id,
                "senderId" to uid,
                "senderName" to senderName.take(60).ifBlank { "Member" },
                "memberUids" to group.memberUids,
                "type" to type,
                "text" to cleanText,
                "mediaUrl" to mediaUrl?.take(280_000),
                "fileName" to fileName?.take(150),
                "replyToMessageId" to replyTo?.id?.takeIf { it.isNotBlank() },
                "replyToText" to replyTo?.text?.take(300)?.takeIf { it.isNotBlank() },
                "reactions" to emptyMap<String, String>(),
                "deletedForEveryone" to false,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            ).filterValues { it != null }
            db.runBatch { batch ->
                batch.set(msgRef, payload)
                batch.update(
                    groupRef,
                    mapOf(
                        "lastMessageText" to preview,
                        "lastMessageSenderName" to senderName.take(60),
                        "lastMessageAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, msgRef.path)
            Result.failure(e)
        }
    }

    suspend fun toggleGroupReaction(groupId: String, msg: GroupMessage, emoji: String): Result<Unit> {
        val uid = requireUserId()
        val next = msg.reactions.toMutableMap()
        if (next[uid] == emoji) next.remove(uid) else next[uid] = emoji
        return try {
            db.collection("groups").document(groupId).collection("messages").document(msg.id)
                .update(mapOf("reactions" to next, "updatedAt" to FieldValue.serverTimestamp())).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "groups/$groupId/messages/${msg.id}")
            Result.failure(e)
        }
    }

    suspend fun addGroupMemberByUsername(group: GroupChat, username: String, userRepo: UserRepository): Result<Unit> {
        val uid = requireUserId()
        if (uid !in group.adminUids) return Result.failure(IllegalAccessException("Only admins can add members"))
        val found = userRepo.findUserByExactUsername(username).getOrElse { return Result.failure(it) }
            ?: return Result.failure(IllegalArgumentException("No user found with @$username"))
        val nextMembers = (group.memberUids + found.userId).distinct()
        return try {
            db.collection("groups").document(group.id).update(
                mapOf(
                    "memberUids" to nextMembers,
                    "memberCount" to nextMembers.size.toLong(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "groups/${group.id}")
            Result.failure(e)
        }
    }

    suspend fun updateGroupSettings(
        group: GroupChat,
        name: String,
        description: String,
        onlyAdminsCanMessage: Boolean
    ): Result<Unit> {
        val uid = requireUserId()
        if (uid !in group.adminUids) return Result.failure(IllegalAccessException("Only group admins can update settings"))
        return try {
            db.collection("groups").document(group.id).update(
                mapOf(
                    "name" to name.trim().take(60),
                    "description" to description.trim().take(300),
                    "onlyAdminsCanMessage" to onlyAdminsCanMessage,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "groups/${group.id}")
            Result.failure(e)
        }
    }

    suspend fun removeOrLeaveGroup(group: GroupChat, targetUid: String): Result<Unit> {
        val uid = requireUserId()
        if (targetUid != uid && uid !in group.adminUids) {
            return Result.failure(IllegalAccessException("Only admins can remove other members"))
        }
        if (targetUid == group.ownerId) {
            return Result.failure(IllegalStateException("Owner cannot leave without deleting the group"))
        }
        val nextMembers = group.memberUids.filter { it != targetUid }
        val nextAdmins = group.adminUids.filter { it != targetUid }
        return try {
            db.collection("groups").document(group.id).update(
                mapOf(
                    "memberUids" to nextMembers,
                    "adminUids" to nextAdmins,
                    "memberCount" to nextMembers.size.toLong().coerceAtLeast(1L),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "groups/${group.id}")
            Result.failure(e)
        }
    }

    suspend fun deleteGroup(group: GroupChat): Result<Unit> {
        val uid = requireUserId()
        if (group.ownerId != uid) return Result.failure(IllegalAccessException("Only group owner can delete"))
        return try {
            db.collection("groups").document(group.id).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "groups/${group.id}")
            Result.failure(e)
        }
    }

    // ===================== CHANNELS =====================

    fun observePublicChannels(): Flow<List<Channel>> =
        db.collection("channels")
            .whereEqualTo("visibility", "public")
            .snapshots()
            .map { snap ->
                snap.toObjects(Channel::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.followerCount }
            }

    fun observeFollowedChannels(uid: String): Flow<List<Channel>> =
        db.collection("channels")
            .whereArrayContains("followerUids", uid)
            .snapshots()
            .map { snap ->
                snap.toObjects(Channel::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.updatedAt ?: Timestamp(0, 0) }
            }

    fun observeChannel(channelId: String): Flow<Channel?> =
        db.collection("channels").document(channelId)
            .snapshots()
            .map { it.toObject(Channel::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }

    fun observeChannelPosts(channel: Channel, uid: String): Flow<List<ChannelPost>> {
        val base = db.collection("channelPosts").whereEqualTo("channelId", channel.id)
        val aligned = if (channel.visibility == "public") {
            base.whereEqualTo("channelVisibility", "public")
        } else {
            base.whereArrayContains("allowedViewerUids", uid)
        }
        return aligned.snapshots().map { snap ->
            snap.toObjects(ChannelPost::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
        }
    }

    suspend fun createChannel(
        name: String,
        handle: String,
        description: String,
        visibility: String,
        allowFollowerPosts: Boolean,
        photoUrl: String? = null
    ): Result<String> {
        val uid = requireUserId()
        val cleanHandle = handle.trim().removePrefix("@").lowercase()
        if (!Regex("^[a-z0-9_]{3,24}$").matches(cleanHandle)) {
            return Result.failure(IllegalArgumentException("Handle must be 3–24 lowercase letters, numbers, or _"))
        }
        val cleanName = name.trim().take(60)
        if (cleanName.isBlank()) return Result.failure(IllegalArgumentException("Channel name required"))
        val docRef = db.collection("channels").document()
        return try {
            val payload = mapOf(
                "name" to cleanName,
                "handle" to cleanHandle,
                "description" to description.trim().take(400),
                "photoUrl" to photoUrl?.take(280_000),
                "ownerId" to uid,
                "adminUids" to listOf(uid),
                "followerUids" to listOf(uid),
                "followerCount" to 1L,
                "visibility" to if (visibility == "private") "private" else "public",
                "allowFollowerPosts" to allowFollowerPosts,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            ).filterValues { it != null }
            docRef.set(payload).await()
            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun toggleFollowChannel(channel: Channel): Result<Unit> {
        val uid = requireUserId()
        val isFollowing = uid in channel.followerUids
        val next = if (isFollowing) channel.followerUids - uid else (channel.followerUids + uid).distinct()
        return try {
            db.collection("channels").document(channel.id).update(
                mapOf(
                    "followerUids" to next,
                    "followerCount" to next.size.toLong(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "channels/${channel.id}")
            Result.failure(e)
        }
    }

    suspend fun publishChannelPost(
        channel: Channel,
        authorName: String,
        type: String,
        text: String,
        mediaUrl: String? = null
    ): Result<Unit> {
        val uid = requireUserId()
        val canPublish = uid in channel.adminUids || channel.allowFollowerPosts
        if (!canPublish) {
            return Result.failure(IllegalAccessException("Only channel admins can publish posts"))
        }
        val cleanText = text.trim().take(2000)
        if (cleanText.isBlank() && mediaUrl.isNullOrBlank()) {
            return Result.failure(IllegalArgumentException("Post cannot be empty"))
        }
        val docRef = db.collection("channelPosts").document()
        return try {
            val viewers = (channel.adminUids + channel.followerUids).distinct().take(500)
            val payload = mapOf(
                "channelId" to channel.id,
                "authorId" to uid,
                "authorName" to authorName.take(60),
                "channelVisibility" to channel.visibility,
                "allowedViewerUids" to viewers,
                "type" to type,
                "text" to cleanText,
                "mediaUrl" to mediaUrl?.take(280_000),
                "viewCount" to 1L,
                "reactions" to emptyMap<String, String>(),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            ).filterValues { it != null }
            docRef.set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun reactToChannelPost(post: ChannelPost, emoji: String): Result<Unit> {
        val uid = requireUserId()
        val next = post.reactions.toMutableMap()
        if (next[uid] == emoji) next.remove(uid) else next[uid] = emoji
        return try {
            db.collection("channelPosts").document(post.id).update(
                mapOf(
                    "reactions" to next,
                    "viewCount" to FieldValue.increment(1L),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "channelPosts/${post.id}")
            Result.failure(e)
        }
    }

    suspend fun deleteChannelPost(postId: String): Result<Unit> {
        requireUserId()
        return try {
            db.collection("channelPosts").document(postId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "channelPosts/$postId")
            Result.failure(e)
        }
    }

    // ===================== COMMUNITIES =====================

    fun observePublicCommunities(): Flow<List<Community>> =
        db.collection("communities")
            .whereEqualTo("visibility", "public")
            .snapshots()
            .map { snap ->
                snap.toObjects(Community::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.memberUids.size }
            }

    fun observeMyCommunities(uid: String): Flow<List<Community>> =
        db.collection("communities")
            .whereArrayContains("memberUids", uid)
            .snapshots()
            .map { snap ->
                snap.toObjects(Community::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.updatedAt ?: Timestamp(0, 0) }
            }

    suspend fun createCommunity(
        name: String,
        description: String,
        announcement: String,
        visibility: String = "public"
    ): Result<String> {
        val uid = requireUserId()
        val cleanName = name.trim().take(60)
        if (cleanName.isBlank()) return Result.failure(IllegalArgumentException("Community name required"))
        val docRef = db.collection("communities").document()
        return try {
            docRef.set(
                mapOf(
                    "name" to cleanName,
                    "description" to description.trim().take(400),
                    "ownerId" to uid,
                    "adminUids" to listOf(uid),
                    "memberUids" to listOf(uid),
                    "groupIds" to emptyList<String>(),
                    "announcementText" to announcement.trim().take(500).ifBlank { "Welcome to $cleanName!" },
                    "visibility" to if (visibility == "private") "private" else "public",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun toggleJoinCommunity(community: Community): Result<Unit> {
        val uid = requireUserId()
        if (uid == community.ownerId) {
            return Result.failure(IllegalStateException("Community owner cannot leave"))
        }
        val next = if (uid in community.memberUids) community.memberUids - uid else (community.memberUids + uid).distinct()
        return try {
            db.collection("communities").document(community.id).update(
                mapOf("memberUids" to next, "updatedAt" to FieldValue.serverTimestamp())
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "communities/${community.id}")
            Result.failure(e)
        }
    }

    suspend fun postCommunityAnnouncement(community: Community, announcement: String): Result<Unit> {
        val uid = requireUserId()
        if (uid !in community.adminUids) return Result.failure(IllegalAccessException("Only community admins can post announcements"))
        return try {
            db.collection("communities").document(community.id).update(
                mapOf(
                    "announcementText" to announcement.trim().take(500),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "communities/${community.id}")
            Result.failure(e)
        }
    }

    suspend fun linkGroupToCommunity(community: Community, groupId: String): Result<Unit> {
        val uid = requireUserId()
        if (uid !in community.adminUids) return Result.failure(IllegalAccessException("Only admins can link groups"))
        val nextGroups = (community.groupIds + groupId).distinct().take(50)
        return try {
            db.collection("communities").document(community.id).update(
                mapOf("groupIds" to nextGroups, "updatedAt" to FieldValue.serverTimestamp())
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "communities/${community.id}")
            Result.failure(e)
        }
    }

    // ===================== NOTIFICATIONS =====================

    fun observeNotifications(uid: String): Flow<List<AppNotification>> =
        db.collection("users").document(uid).collection("notifications")
            .snapshots()
            .map { snap ->
                snap.toObjects(AppNotification::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }

    suspend fun markNotificationRead(uid: String, notificationId: String): Result<Unit> {
        return try {
            db.collection("users").document(uid).collection("notifications").document(notificationId)
                .update("read", true).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // ===================== ADMIN PANEL (PROTECTED) =====================

    fun observeAllUsersAdmin(): Flow<List<UserProfile>> =
        db.collection("users")
            .snapshots()
            .map { snap ->
                snap.toObjects(UserProfile::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }

    fun observeReportsAdmin(): Flow<List<ModerationReport>> =
        db.collection("reports")
            .snapshots()
            .map { snap ->
                snap.toObjects(ModerationReport::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }

    fun observeAdminRoles(): Flow<List<AdminRole>> =
        db.collection("adminRoles")
            .snapshots()
            .map { snap ->
                snap.toObjects(AdminRole::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }

    fun observeAdminLogs(): Flow<List<AdminLog>> =
        db.collection("adminLogs")
            .snapshots()
            .map { snap ->
                snap.toObjects(AdminLog::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAt ?: Timestamp(0, 0) }
            }

    suspend fun fetchAdminStats(): Result<AdminOverviewStats> {
        return try {
            val usersSnap = db.collection("users").get().await()
            val users = usersSnap.toObjects(UserProfile::class.java)
            val chatsCount = db.collection("chats").get().await().size()
            val groupsCount = db.collection("groups").get().await().size()
            val channelsCount = db.collection("channels").get().await().size()
            val pendingReports = db.collection("reports").get().await()
                .toObjects(ModerationReport::class.java)
                .count { it.status == "pending" }
            Result.success(
                AdminOverviewStats(
                    totalUsers = users.size,
                    activeUsers = users.count { it.accountStatus == "active" },
                    bannedUsers = users.count { it.accountStatus in listOf("banned", "suspended", "disabled") },
                    totalChats = chatsCount,
                    totalGroups = groupsCount,
                    totalChannels = channelsCount,
                    pendingReports = pendingReports
                )
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.LIST, "adminStats")
            Result.failure(e)
        }
    }

    private suspend fun recordAdminAudit(
        actorUid: String,
        actorName: String,
        action: String,
        targetId: String,
        targetType: String,
        details: String
    ) {
        try {
            db.collection("adminLogs").document().set(
                mapOf(
                    "actorUid" to actorUid,
                    "actorName" to actorName.take(60),
                    "action" to action.take(80),
                    "targetId" to targetId.take(260),
                    "targetType" to targetType.take(40),
                    "details" to details.take(400),
                    "createdAt" to FieldValue.serverTimestamp()
                )
            ).await()
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, "adminLogs")
        }
    }

    suspend fun adminSetUserAccountStatus(
        actor: UserProfile,
        target: UserProfile,
        newStatus: String
    ): Result<Unit> {
        val uid = requireUserId()
        if (newStatus !in listOf("active", "suspended", "banned", "disabled")) {
            return Result.failure(IllegalArgumentException("Invalid status"))
        }
        return try {
            db.collection("users").document(target.userId).update(
                mapOf(
                    "accountStatus" to newStatus,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            recordAdminAudit(
                actorUid = uid,
                actorName = actor.displayName,
                action = "SET_STATUS_${newStatus.uppercase()}",
                targetId = target.userId,
                targetType = "user",
                details = "Changed @${target.username} status to $newStatus"
            )
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "users/${target.userId}")
            Result.failure(e)
        }
    }

    suspend fun adminDeleteUser(actor: UserProfile, target: UserProfile): Result<Unit> {
        val uid = requireUserId()
        if (target.userId == uid) return Result.failure(IllegalStateException("Cannot delete your own admin account"))
        return try {
            db.collection("users").document(target.userId).delete().await()
            if (target.username.isNotBlank()) {
                try { db.collection("usernames").document(target.username).delete().await() } catch (_: Exception) { }
            }
            recordAdminAudit(
                actorUid = uid,
                actorName = actor.displayName,
                action = "DELETE_USER",
                targetId = target.userId,
                targetType = "user",
                details = "Deleted user @${target.username}"
            )
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "users/${target.userId}")
            Result.failure(e)
        }
    }

    suspend fun adminGrantRole(
        actor: UserProfile,
        targetUid: String,
        targetEmail: String,
        role: String
    ): Result<Unit> {
        val uid = requireUserId()
        if (role !in listOf("super_admin", "moderator")) return Result.failure(IllegalArgumentException("Invalid role"))
        return try {
            db.collection("adminRoles").document(targetUid).set(
                mapOf(
                    "userId" to targetUid,
                    "email" to targetEmail.trim().take(200),
                    "role" to role,
                    "grantedBy" to uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            recordAdminAudit(
                actorUid = uid,
                actorName = actor.displayName,
                action = "GRANT_ADMIN_ROLE",
                targetId = targetUid,
                targetType = "adminRole",
                details = "Granted $role to $targetUid"
            )
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, "adminRoles/$targetUid")
            Result.failure(e)
        }
    }

    suspend fun adminRevokeRole(actor: UserProfile, targetUid: String): Result<Unit> {
        val uid = requireUserId()
        return try {
            db.collection("adminRoles").document(targetUid).delete().await()
            recordAdminAudit(
                actorUid = uid,
                actorName = actor.displayName,
                action = "REVOKE_ADMIN_ROLE",
                targetId = targetUid,
                targetType = "adminRole",
                details = "Revoked admin role for $targetUid"
            )
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "adminRoles/$targetUid")
            Result.failure(e)
        }
    }

    suspend fun adminResolveReport(actor: UserProfile, report: ModerationReport, newStatus: String): Result<Unit> {
        val uid = requireUserId()
        return try {
            db.collection("reports").document(report.id).update(
                mapOf(
                    "status" to newStatus,
                    "reviewedBy" to uid,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            recordAdminAudit(
                actorUid = uid,
                actorName = actor.displayName,
                action = "RESOLVE_REPORT_${newStatus.uppercase()}",
                targetId = report.id,
                targetType = report.targetType,
                details = "Marked report on ${report.targetId} as $newStatus"
            )
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "reports/${report.id}")
            Result.failure(e)
        }
    }
}
