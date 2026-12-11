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
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

class ChatRepository(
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

    fun deterministicChatId(uidA: String, uidB: String): String =
        listOf(uidA, uidB).sorted().joinToString("_")

    fun observeMyChats(uid: String): Flow<List<Chat>> =
        db.collection("chats")
            .whereArrayContains("memberUids", uid)
            .snapshots()
            .map { snap ->
                snap.toObjects(Chat::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.lastMessageAt ?: it.updatedAt ?: Timestamp(0, 0) }
            }

    fun observeChat(chatId: String): Flow<Chat?> =
        db.collection("chats").document(chatId)
            .snapshots()
            .map { it.toObject(Chat::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }

    fun observeMessages(chatId: String, uid: String, limitCount: Long = 80L): Flow<List<ChatMessage>> =
        db.collection("chats").document(chatId).collection("messages")
            .whereArrayContains("memberUids", uid)
            .limit(limitCount)
            .snapshots()
            .map { snap ->
                snap.toObjects(ChatMessage::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .filterNot { uid in it.deletedForUids }
                    .sortedBy { it.createdAt ?: Timestamp(Long.MAX_VALUE, 0) }
            }

    suspend fun openOrCreateChat(me: UserProfile, other: UserProfile): Result<String> {
        val uid = requireUserId()
        if (other.userId.isBlank() || other.userId == uid) {
            return Result.failure(IllegalArgumentException("Choose another user to message"))
        }
        val chatId = deterministicChatId(uid, other.userId)
        val chatRef = db.collection("chats").document(chatId)
        return try {
            val snap = chatRef.get().await()
            if (!snap.exists()) {
                val sortedMembers = listOf(uid, other.userId).sorted()
                val payload = mapOf(
                    "memberUids" to sortedMembers,
                    "memberNames" to mapOf(uid to me.displayName, other.userId to other.displayName),
                    "memberPhotos" to mapOf(uid to me.photoUrl, other.userId to other.photoUrl),
                    "lastMessageText" to "",
                    "lastMessageSenderId" to "",
                    "unreadCounts" to mapOf(uid to 0L, other.userId to 0L),
                    "typingUids" to emptyList<String>(),
                    "archivedBy" to emptyList<String>(),
                    "mutedBy" to emptyList<String>(),
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                chatRef.set(payload).await()
            }
            Result.success(chatId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, chatRef.path)
            Result.failure(e)
        }
    }

    suspend fun sendMessage(
        chat: Chat,
        senderName: String,
        type: String = "text",
        text: String,
        mediaUrl: String? = null,
        fileName: String? = null,
        replyTo: ChatMessage? = null,
        forwarded: Boolean = false
    ): Result<Unit> {
        val uid = requireUserId()
        val cleanText = text.trim().take(2000)
        if (cleanText.isBlank() && mediaUrl.isNullOrBlank()) {
            return Result.failure(IllegalArgumentException("Message cannot be empty"))
        }
        val chatRef = db.collection("chats").document(chat.id)
        val msgRef = chatRef.collection("messages").document()
        val otherUid = chat.memberUids.firstOrNull { it != uid } ?: uid

        return try {
            val msgPayload = mapOf(
                "chatId" to chat.id,
                "senderId" to uid,
                "senderName" to senderName.take(60).ifBlank { "User" },
                "memberUids" to chat.memberUids,
                "type" to type,
                "text" to cleanText,
                "mediaUrl" to mediaUrl?.take(280_000),
                "fileName" to fileName?.take(150),
                "replyToMessageId" to replyTo?.id?.takeIf { it.isNotBlank() },
                "replyToText" to replyTo?.text?.take(300)?.takeIf { it.isNotBlank() },
                "replyToSender" to replyTo?.senderName?.take(60)?.takeIf { it.isNotBlank() },
                "forwarded" to forwarded,
                "edited" to false,
                "deletedForEveryone" to false,
                "deletedForUids" to emptyList<String>(),
                "readByUids" to listOf(uid),
                "reactions" to emptyMap<String, String>(),
                "pinned" to false,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            ).filterValues { it != null }

            val preview = when (type) {
                "image" -> if (cleanText.isBlank()) "📷 Photo" else "📷 $cleanText"
                "document" -> "📎 ${fileName ?: "Document"}"
                else -> cleanText
            }.take(500)

            val newUnreads = chat.unreadCounts.toMutableMap()
            newUnreads[uid] = 0L
            newUnreads[otherUid] = (newUnreads[otherUid] ?: 0L) + 1L

            db.runBatch { batch ->
                batch.set(msgRef, msgPayload)
                batch.update(
                    chatRef,
                    mapOf(
                        "lastMessageText" to preview,
                        "lastMessageSenderId" to uid,
                        "lastMessageAt" to FieldValue.serverTimestamp(),
                        "unreadCounts" to newUnreads,
                        "typingUids" to chat.typingUids.filter { it != uid },
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()

            // Best-effort notification entry for recipient
            if (otherUid != uid) {
                try {
                    db.collection("users").document(otherUid)
                        .collection("notifications").document()
                        .set(
                            mapOf(
                                "userId" to otherUid,
                                "title" to senderName.take(100),
                                "body" to preview.take(300),
                                "type" to "message",
                                "targetId" to chat.id,
                                "read" to false,
                                "createdAt" to FieldValue.serverTimestamp()
                            )
                        ).await()
                } catch (_: Exception) { }
            }

            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, msgRef.path)
            Result.failure(e)
        }
    }

    suspend fun markChatRead(chat: Chat, messages: List<ChatMessage>): Result<Unit> {
        val uid = requireUserId()
        return try {
            val chatRef = db.collection("chats").document(chat.id)
            val newUnreads = chat.unreadCounts.toMutableMap()
            if ((newUnreads[uid] ?: 0L) != 0L) {
                newUnreads[uid] = 0L
                chatRef.update(
                    mapOf(
                        "unreadCounts" to newUnreads,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            val unreadMsgs = messages.filter { it.senderId != uid && uid !in it.readByUids }.takeLast(20)
            if (unreadMsgs.isNotEmpty()) {
                db.runBatch { batch ->
                    unreadMsgs.forEach { m ->
                        val ref = chatRef.collection("messages").document(m.id)
                        batch.update(
                            ref,
                            mapOf(
                                "readByUids" to (m.readByUids + uid).distinct(),
                                "updatedAt" to FieldValue.serverTimestamp()
                            )
                        )
                    }
                }.await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "chats/${chat.id}")
            Result.failure(e)
        }
    }

    suspend fun setTyping(chat: Chat, isTyping: Boolean): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.success(Unit)
        val currentlyTyping = uid in chat.typingUids
        if (currentlyTyping == isTyping) return Result.success(Unit)
        val next = if (isTyping) (chat.typingUids + uid).distinct() else chat.typingUids.filter { it != uid }
        return try {
            db.collection("chats").document(chat.id).update(
                mapOf(
                    "typingUids" to next,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun editMessage(chatId: String, message: ChatMessage, newText: String): Result<Unit> {
        val uid = requireUserId()
        if (message.senderId != uid) return Result.failure(IllegalAccessException("Only sender can edit"))
        val clean = newText.trim().take(2000)
        if (clean.isBlank()) return Result.failure(IllegalArgumentException("Message cannot be empty"))
        val path = "chats/$chatId/messages/${message.id}"
        return try {
            db.document(path).update(
                mapOf(
                    "text" to clean,
                    "edited" to true,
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

    suspend fun deleteMessageForMe(chatId: String, message: ChatMessage): Result<Unit> {
        val uid = requireUserId()
        val path = "chats/$chatId/messages/${message.id}"
        return try {
            db.document(path).update(
                mapOf(
                    "deletedForUids" to (message.deletedForUids + uid).distinct(),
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

    suspend fun deleteMessageForEveryone(chatId: String, message: ChatMessage): Result<Unit> {
        val uid = requireUserId()
        if (message.senderId != uid) return Result.failure(IllegalAccessException("Only sender can delete for everyone"))
        val ageMs = System.currentTimeMillis() - (message.createdAt?.toDate()?.time ?: System.currentTimeMillis())
        if (ageMs > 15 * 60 * 1000L) {
            return Result.failure(IllegalStateException("Delete for everyone is only available within 15 minutes"))
        }
        val path = "chats/$chatId/messages/${message.id}"
        return try {
            db.document(path).update(
                mapOf(
                    "text" to "This message was deleted",
                    "deletedForEveryone" to true,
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

    suspend fun toggleReaction(chatId: String, message: ChatMessage, emoji: String): Result<Unit> {
        val uid = requireUserId()
        val path = "chats/$chatId/messages/${message.id}"
        val next = message.reactions.toMutableMap()
        if (next[uid] == emoji) next.remove(uid) else next[uid] = emoji
        return try {
            db.document(path).update(
                mapOf(
                    "reactions" to next,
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

    suspend fun pinMessage(chatId: String, message: ChatMessage): Result<Unit> {
        requireUserId()
        val nextPinned = !message.pinned
        return try {
            db.runBatch { batch ->
                batch.update(
                    db.collection("chats").document(chatId).collection("messages").document(message.id),
                    mapOf("pinned" to nextPinned, "updatedAt" to FieldValue.serverTimestamp())
                )
                batch.update(
                    db.collection("chats").document(chatId),
                    mapOf(
                        "pinnedMessageId" to if (nextPinned) message.id else "",
                        "pinnedMessageText" to if (nextPinned) message.text.take(300) else "",
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "chats/$chatId")
            Result.failure(e)
        }
    }

    suspend fun toggleArchive(chat: Chat): Result<Unit> {
        val uid = requireUserId()
        val next = if (uid in chat.archivedBy) chat.archivedBy - uid else (chat.archivedBy + uid).distinct()
        return try {
            db.collection("chats").document(chat.id).update(
                mapOf("archivedBy" to next, "updatedAt" to FieldValue.serverTimestamp())
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "chats/${chat.id}")
            Result.failure(e)
        }
    }

    suspend fun toggleMute(chat: Chat): Result<Unit> {
        val uid = requireUserId()
        val next = if (uid in chat.mutedBy) chat.mutedBy - uid else (chat.mutedBy + uid).distinct()
        return try {
            db.collection("chats").document(chat.id).update(
                mapOf("mutedBy" to next, "updatedAt" to FieldValue.serverTimestamp())
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "chats/${chat.id}")
            Result.failure(e)
        }
    }

    suspend fun clearChatForMe(chatId: String, messages: List<ChatMessage>): Result<Unit> {
        val uid = requireUserId()
        return try {
            messages.chunked(400).forEach { chunk ->
                db.runBatch { batch ->
                    chunk.forEach { msg ->
                        val ref = db.collection("chats").document(chatId).collection("messages").document(msg.id)
                        batch.update(
                            ref,
                            mapOf(
                                "deletedForUids" to (msg.deletedForUids + uid).distinct(),
                                "updatedAt" to FieldValue.serverTimestamp()
                            )
                        )
                    }
                }.await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, "chats/$chatId/messages")
            Result.failure(e)
        }
    }
}
