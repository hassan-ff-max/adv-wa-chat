package com.example.ui

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.AdminLog
import com.example.data.AdminOverviewStats
import com.example.data.AdminRole
import com.example.data.AppNotification
import com.example.data.BlockedUser
import com.example.data.Channel
import com.example.data.ChannelPost
import com.example.data.Chat
import com.example.data.ChatMessage
import com.example.data.ChatRepository
import com.example.data.Community
import com.example.data.GroupChat
import com.example.data.GroupMessage
import com.example.data.ModerationReport
import com.example.data.SocialRepository
import com.example.data.StatusUpdate
import com.example.data.StatusView
import com.example.data.UiState
import com.example.data.UserPrivateInfo
import com.example.data.UserProfile
import com.example.data.UserRepository
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@OptIn(ExperimentalCoroutinesApi::class)
class MainViewModel(
    val userRepository: UserRepository,
    val chatRepository: ChatRepository,
    val socialRepository: SocialRepository,
    val currentUserId: String
) : ViewModel() {

    private companion object {
        const val TAG = "MainViewModel"
        const val STOP_TIMEOUT_MS = 5000L
    }

    private val _events = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val events: SharedFlow<String> = _events.asSharedFlow()

    private val _isAdmin = MutableStateFlow(false)
    val isAdmin: StateFlow<Boolean> = _isAdmin.asStateFlow()

    private val _adminStats = MutableStateFlow<AdminOverviewStats?>(null)
    val adminStats: StateFlow<AdminOverviewStats?> = _adminStats.asStateFlow()

    private val _bootstrapError = MutableStateFlow<String?>(null)
    val bootstrapError: StateFlow<String?> = _bootstrapError.asStateFlow()

    init {
        viewModelScope.launch {
            val res = userRepository.ensureUserProfileExists()
            res.onFailure { _bootstrapError.value = it.localizedMessage ?: "Failed to initialize profile" }
            val admin = userRepository.checkIsAdmin()
            _isAdmin.value = admin
            if (admin) refreshAdminStats()
        }
    }

    private fun <T> Flow<T>.toUiStateFlow(label: String): StateFlow<UiState<T>> =
        this.map<T, UiState<T>> { UiState.Success(it) }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val root = firestoreError ?: error
                Log.w(TAG, "Error observing $label", root)
                emit(UiState.Error(root.localizedMessage ?: "Unable to load $label"))
            }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS), UiState.Loading)

    private fun <T> Flow<T>.toSafeStateFlow(initial: T, label: String): StateFlow<T> =
        this.catch { error ->
            val firestoreError = generateSequence(error) { it.cause }
                .filterIsInstance<FirebaseFirestoreException>()
                .firstOrNull()
            if (firestoreError == null && error is CancellationException) throw error
            Log.w(TAG, "Error observing $label", firestoreError ?: error)
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(STOP_TIMEOUT_MS), initial)

    val myProfile: StateFlow<UiState<UserProfile?>> =
        userRepository.observeMyProfile(currentUserId).toUiStateFlow("profile")

    val privateInfo: StateFlow<UserPrivateInfo?> =
        userRepository.observeMyPrivateInfo(currentUserId).toSafeStateFlow(null, "private info")

    val blockedUsers: StateFlow<List<BlockedUser>> =
        userRepository.observeBlockedUsers(currentUserId).toSafeStateFlow(emptyList(), "blocked users")

    val chats: StateFlow<UiState<List<Chat>>> =
        chatRepository.observeMyChats(currentUserId).toUiStateFlow("chats")

    val statuses: StateFlow<UiState<List<StatusUpdate>>> =
        socialRepository.observeActiveStatuses(currentUserId).toUiStateFlow("statuses")

    val groups: StateFlow<UiState<List<GroupChat>>> =
        socialRepository.observeMyGroups(currentUserId).toUiStateFlow("groups")

    val publicChannels: StateFlow<List<Channel>> =
        socialRepository.observePublicChannels().toSafeStateFlow(emptyList(), "public channels")

    val followedChannels: StateFlow<List<Channel>> =
        socialRepository.observeFollowedChannels(currentUserId).toSafeStateFlow(emptyList(), "followed channels")

    val publicCommunities: StateFlow<List<Community>> =
        socialRepository.observePublicCommunities().toSafeStateFlow(emptyList(), "public communities")

    val myCommunities: StateFlow<List<Community>> =
        socialRepository.observeMyCommunities(currentUserId).toSafeStateFlow(emptyList(), "my communities")

    val notifications: StateFlow<List<AppNotification>> =
        socialRepository.observeNotifications(currentUserId).toSafeStateFlow(emptyList(), "notifications")

    // Admin streams gated behind _isAdmin so non-admins never attach admin listeners
    val adminUsers: StateFlow<List<UserProfile>> =
        _isAdmin.flatMapLatest { admin ->
            if (admin) socialRepository.observeAllUsersAdmin() else flowOf(emptyList())
        }.toSafeStateFlow(emptyList(), "admin users")

    val adminReports: StateFlow<List<ModerationReport>> =
        _isAdmin.flatMapLatest { admin ->
            if (admin) socialRepository.observeReportsAdmin() else flowOf(emptyList())
        }.toSafeStateFlow(emptyList(), "admin reports")

    val adminRoles: StateFlow<List<AdminRole>> =
        _isAdmin.flatMapLatest { admin ->
            if (admin) socialRepository.observeAdminRoles() else flowOf(emptyList())
        }.toSafeStateFlow(emptyList(), "admin roles")

    val adminLogs: StateFlow<List<AdminLog>> =
        _isAdmin.flatMapLatest { admin ->
            if (admin) socialRepository.observeAdminLogs() else flowOf(emptyList())
        }.toSafeStateFlow(emptyList(), "admin logs")

    fun notifyUser(msg: String) {
        _events.tryEmit(msg)
    }

    fun refreshAdminStats() {
        viewModelScope.launch {
            if (_isAdmin.value) {
                socialRepository.fetchAdminStats().onSuccess { _adminStats.value = it }
            }
        }
    }

    fun setOnline(online: Boolean) {
        viewModelScope.launch {
            userRepository.setOnlineStatus(online)
        }
    }

    fun observeChat(chatId: String): Flow<Chat?> =
        chatRepository.observeChat(chatId).catch { error ->
            val fsErr = generateSequence(error) { it.cause }.filterIsInstance<FirebaseFirestoreException>().firstOrNull()
            if (fsErr == null && error is CancellationException) throw error
        }

    fun observeChatMessages(chatId: String, limit: Long = 80L): Flow<List<ChatMessage>> =
        chatRepository.observeMessages(chatId, currentUserId, limit).catch { error ->
            val fsErr = generateSequence(error) { it.cause }.filterIsInstance<FirebaseFirestoreException>().firstOrNull()
            if (fsErr == null && error is CancellationException) throw error
        }

    fun observeGroup(groupId: String): Flow<GroupChat?> =
        socialRepository.observeGroup(groupId).catch { error ->
            val fsErr = generateSequence(error) { it.cause }.filterIsInstance<FirebaseFirestoreException>().firstOrNull()
            if (fsErr == null && error is CancellationException) throw error
        }

    fun observeGroupMessages(groupId: String): Flow<List<GroupMessage>> =
        socialRepository.observeGroupMessages(groupId, currentUserId).catch { error ->
            val fsErr = generateSequence(error) { it.cause }.filterIsInstance<FirebaseFirestoreException>().firstOrNull()
            if (fsErr == null && error is CancellationException) throw error
        }

    fun observeChannel(channelId: String): Flow<Channel?> =
        socialRepository.observeChannel(channelId).catch { error ->
            val fsErr = generateSequence(error) { it.cause }.filterIsInstance<FirebaseFirestoreException>().firstOrNull()
            if (fsErr == null && error is CancellationException) throw error
        }

    fun observeChannelPosts(channel: Channel): Flow<List<ChannelPost>> =
        socialRepository.observeChannelPosts(channel, currentUserId).catch { error ->
            val fsErr = generateSequence(error) { it.cause }.filterIsInstance<FirebaseFirestoreException>().firstOrNull()
            if (fsErr == null && error is CancellationException) throw error
        }

    fun observeStatusViews(statusId: String, ownerId: String): Flow<List<StatusView>> =
        socialRepository.observeStatusViews(statusId, ownerId).catch { error ->
            val fsErr = generateSequence(error) { it.cause }.filterIsInstance<FirebaseFirestoreException>().firstOrNull()
            if (fsErr == null && error is CancellationException) throw error
        }
}
