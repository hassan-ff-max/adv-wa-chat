package com.example.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Chat
import androidx.compose.material.icons.automirrored.rounded.VolumeOff
import androidx.compose.material.icons.rounded.Archive
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.GroupAdd
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.PersonSearch
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.Chat
import com.example.data.GroupChat
import com.example.data.TimeFormatter
import com.example.data.UiState
import com.example.data.UserProfile
import com.example.ui.MainViewModel
import com.example.ui.components.EmptyStateView
import com.example.ui.components.ErrorStateView
import com.example.ui.components.LoadingStateView
import com.example.ui.components.UserAvatar
import kotlinx.coroutines.launch

private enum class ChatFilter(val label: String) {
    ALL("All"),
    UNREAD("Unread"),
    GROUPS("Groups"),
    ARCHIVED("Archived")
}

@Composable
fun ChatsTabScreen(
    viewModel: MainViewModel,
    me: UserProfile,
    onOpenChat: (String) -> Unit,
    onOpenGroup: (String) -> Unit,
    onOpenFindUser: () -> Unit
) {
    val chatsState by viewModel.chats.collectAsStateWithLifecycle()
    val groupsState by viewModel.groups.collectAsStateWithLifecycle()
    val blocked by viewModel.blockedUsers.collectAsStateWithLifecycle()
    val blockedIds = remember(blocked) { blocked.map { it.blockedUid }.toSet() }

    var searchQuery by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf(ChatFilter.ALL) }
    var showCreateGroupDialog by remember { mutableStateOf(false) }

    Scaffold(
        floatingActionButton = {
            Column(
                horizontalAlignment = Alignment.End,
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                FloatingActionButton(
                    onClick = { showCreateGroupDialog = true },
                    containerColor = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                    modifier = Modifier.size(48.dp).testTag("create_group_fab")
                ) {
                    Icon(Icons.Rounded.GroupAdd, contentDescription = "Create group")
                }
                FloatingActionButton(
                    onClick = onOpenFindUser,
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                    modifier = Modifier.testTag("new_chat_fab")
                ) {
                    Icon(Icons.Rounded.PersonSearch, contentDescription = "New chat by username")
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text("Search chats or groups...") },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                trailingIcon = {
                    if (searchQuery.isNotEmpty()) {
                        IconButton(onClick = { searchQuery = "" }) {
                            Icon(Icons.Rounded.Close, contentDescription = "Clear search")
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(26.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
                    .testTag("chats_search_input")
            )

            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(bottom = 8.dp)
            ) {
                items(ChatFilter.entries) { item ->
                    FilterChip(
                        selected = filter == item,
                        onClick = { filter = item },
                        label = { Text(item.label) }
                    )
                }
            }

            when (val cState = chatsState) {
                is UiState.Loading -> LoadingStateView("Loading conversations...")
                is UiState.Error -> ErrorStateView(cState.message)
                is UiState.Success -> {
                    val allChats = cState.data.filter { chat ->
                        val partnerId = chat.memberUids.firstOrNull { it != me.userId }
                        partnerId == null || partnerId !in blockedIds
                    }
                    val allGroups = (groupsState as? UiState.Success)?.data ?: emptyList()

                    val q = searchQuery.trim().lowercase()
                    val filteredChats = allChats.filter { chat ->
                        val archived = me.userId in chat.archivedBy
                        val unread = (chat.unreadCounts[me.userId] ?: 0L) > 0L
                        val matchesFilter = when (filter) {
                            ChatFilter.ALL -> !archived
                            ChatFilter.UNREAD -> !archived && unread
                            ChatFilter.ARCHIVED -> archived
                            ChatFilter.GROUPS -> false
                        }
                        val otherId = chat.memberUids.firstOrNull { it != me.userId } ?: me.userId
                        val name = chat.memberNames[otherId] ?: ""
                        val matchesQuery = q.isEmpty() ||
                            name.lowercase().contains(q) ||
                            chat.lastMessageText.lowercase().contains(q)
                        matchesFilter && matchesQuery
                    }

                    val filteredGroups = if (filter == ChatFilter.ALL || filter == ChatFilter.GROUPS) {
                        allGroups.filter { grp ->
                            q.isEmpty() ||
                                grp.name.lowercase().contains(q) ||
                                grp.lastMessageText.lowercase().contains(q)
                        }
                    } else emptyList()

                    if (filteredChats.isEmpty() && filteredGroups.isEmpty()) {
                        Box(
                            modifier = Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center
                        ) {
                            EmptyStateView(
                                icon = Icons.AutoMirrored.Rounded.Chat,
                                title = if (filter == ChatFilter.ARCHIVED) "No archived chats" else "Start a conversation",
                                subtitle = "Search any user by exact @username or create a group to begin chatting in real time.",
                                actionLabel = "Find Users",
                                onAction = onOpenFindUser
                            )
                        }
                    } else {
                        LazyColumn(
                            contentPadding = PaddingValues(bottom = 96.dp),
                            modifier = Modifier.fillMaxSize()
                        ) {
                            if (filteredChats.isNotEmpty()) {
                                items(filteredChats, key = { "chat_${it.id}" }) { chat ->
                                    ChatRowItem(
                                        chat = chat,
                                        myUid = me.userId,
                                        onClick = { onOpenChat(chat.id) }
                                    )
                                    HorizontalDivider(
                                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.2f),
                                        modifier = Modifier.padding(start = 78.dp, end = 16.dp)
                                    )
                                }
                            }
                            if (filteredGroups.isNotEmpty()) {
                                item {
                                    Text(
                                        text = "GROUPS (${filteredGroups.size})",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)
                                    )
                                }
                                items(filteredGroups, key = { "group_${it.id}" }) { group ->
                                    GroupRowItem(group = group, onClick = { onOpenGroup(group.id) })
                                    HorizontalDivider(
                                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.2f),
                                        modifier = Modifier.padding(start = 78.dp, end = 16.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateGroupDialog) {
        CreateGroupDialog(
            viewModel = viewModel,
            me = me,
            onDismiss = { showCreateGroupDialog = false },
            onCreated = { gid ->
                showCreateGroupDialog = false
                onOpenGroup(gid)
            }
        )
    }
}

@Composable
private fun ChatRowItem(chat: Chat, myUid: String, onClick: () -> Unit) {
    val otherUid = chat.memberUids.firstOrNull { it != myUid } ?: myUid
    val name = chat.memberNames[otherUid]?.ifBlank { "Hassan X User" } ?: "Hassan X User"
    val photo = chat.memberPhotos[otherUid]
    val unread = (chat.unreadCounts[myUid] ?: 0L).toInt()
    val isMuted = myUid in chat.mutedBy
    val isArchived = myUid in chat.archivedBy
    val isTyping = otherUid in chat.typingUids

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        UserAvatar(photoUrl = photo, displayName = name, size = 52.dp)
        Spacer(Modifier.width(14.dp))
        Column(modifier = Modifier.weight(1f)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = name,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = TimeFormatter.formatShort(chat.lastMessageAt ?: chat.updatedAt),
                    style = MaterialTheme.typography.labelSmall,
                    color = if (unread > 0) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Spacer(Modifier.height(4.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = when {
                        isTyping -> "typing..."
                        chat.lastMessageText.isNotBlank() -> chat.lastMessageText
                        else -> "Say hello on Hassan X Chat"
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (isTyping) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    fontWeight = if (isTyping) FontWeight.SemiBold else FontWeight.Normal,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (isArchived) {
                        Icon(
                            Icons.Rounded.Archive,
                            contentDescription = "Archived",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    if (isMuted) {
                        Icon(
                            Icons.AutoMirrored.Rounded.VolumeOff,
                            contentDescription = "Muted",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    if (unread > 0) {
                        Badge(containerColor = MaterialTheme.colorScheme.primary) {
                            Text(unread.toString(), color = MaterialTheme.colorScheme.onPrimary)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun GroupRowItem(group: GroupChat, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Surface(
            shape = CircleShape,
            color = MaterialTheme.colorScheme.primaryContainer,
            modifier = Modifier.size(52.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(
                    Icons.Rounded.Groups,
                    contentDescription = group.name,
                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(26.dp)
                )
            }
        }
        Spacer(Modifier.width(14.dp))
        Column(modifier = Modifier.weight(1f)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = group.name,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = TimeFormatter.formatShort(group.lastMessageAt ?: group.updatedAt),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Spacer(Modifier.height(4.dp))
            Text(
                text = if (group.lastMessageText.isNotBlank()) {
                    "${group.lastMessageSenderName}: ${group.lastMessageText}"
                } else {
                    "${group.memberCount} members"
                },
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
fun CreateGroupDialog(
    viewModel: MainViewModel,
    me: UserProfile,
    communityId: String = "",
    onDismiss: () -> Unit,
    onCreated: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var usernamesRaw by remember { mutableStateOf("") }
    var isSaving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("New Group") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Group Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Description (optional)") },
                    maxLines = 2,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = usernamesRaw,
                    onValueChange = { usernamesRaw = it },
                    label = { Text("Add @usernames (comma-separated)") },
                    placeholder = { Text("e.g. ali_99, sara_x") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                if (error != null) {
                    Text(error!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !isSaving,
                onClick = {
                    scope.launch {
                        isSaving = true
                        error = null
                        val memberIds = mutableListOf<String>()
                        val tokens = usernamesRaw.split(",").map { it.trim().removePrefix("@").lowercase() }.filter { it.isNotBlank() }
                        for (u in tokens) {
                            val res = viewModel.userRepository.findUserByExactUsername(u)
                            val found = res.getOrNull()
                            if (found != null) memberIds.add(found.userId)
                        }
                        viewModel.socialRepository.createGroup(
                            me = me,
                            name = name,
                            description = description,
                            photoUrl = null,
                            initialMemberUids = memberIds,
                            communityId = communityId
                        ).onSuccess { gid ->
                            isSaving = false
                            onCreated(gid)
                        }.onFailure {
                            isSaving = false
                            error = it.localizedMessage ?: "Failed to create group"
                        }
                    }
                }
            ) { Text(if (isSaving) "Creating..." else "Create Group") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}
