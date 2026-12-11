package com.example.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Chat
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.PersonSearch
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.UiState
import com.example.data.UserProfile
import com.example.ui.MainViewModel
import com.example.ui.components.EmptyStateView
import com.example.ui.components.UserAvatar
import kotlinx.coroutines.launch

@Composable
fun DiscoverScreen(
    viewModel: MainViewModel,
    me: UserProfile,
    onOpenChat: (String) -> Unit,
    onOpenGroup: (String) -> Unit,
    onOpenChannel: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var usernameQuery by remember { mutableStateOf("") }
    var globalQuery by remember { mutableStateOf("") }
    var isSearching by remember { mutableStateOf(false) }
    var foundUser by remember { mutableStateOf<UserProfile?>(null) }
    var searchError by remember { mutableStateOf<String?>(null) }
    var hasSearched by remember { mutableStateOf(false) }
    var reportTarget by remember { mutableStateOf<UserProfile?>(null) }

    val chatsState by viewModel.chats.collectAsStateWithLifecycle()
    val groupsState by viewModel.groups.collectAsStateWithLifecycle()
    val publicChannels by viewModel.publicChannels.collectAsStateWithLifecycle()
    val publicCommunities by viewModel.publicCommunities.collectAsStateWithLifecycle()

    LazyColumn(
        contentPadding = PaddingValues(16.dp, 12.dp, 16.dp, 96.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
        modifier = Modifier.fillMaxSize()
    ) {
        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f))
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.PersonSearch, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(8.dp))
                        Text("Find Users by Exact @username", style = MaterialTheme.typography.titleMedium)
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "Private emails are never exposed in public search.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = usernameQuery,
                            onValueChange = { usernameQuery = it },
                            placeholder = { Text("Enter exact @username") },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("find_username_input")
                        )
                        Spacer(Modifier.width(8.dp))
                        Button(
                            enabled = !isSearching,
                            onClick = {
                                scope.launch {
                                    isSearching = true
                                    searchError = null
                                    hasSearched = true
                                    viewModel.userRepository.findUserByExactUsername(usernameQuery)
                                        .onSuccess { foundUser = it }
                                        .onFailure {
                                            foundUser = null
                                            searchError = it.localizedMessage ?: "Search error"
                                        }
                                    isSearching = false
                                }
                            },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.height(54.dp).testTag("find_username_button")
                        ) {
                            if (isSearching) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                            else Text("Find")
                        }
                    }

                    if (searchError != null) {
                        Spacer(Modifier.height(8.dp))
                        Text(searchError!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    }

                    if (hasSearched && !isSearching && searchError == null) {
                        Spacer(Modifier.height(12.dp))
                        val user = foundUser
                        if (user == null) {
                            Text(
                                "No registered account matches @${usernameQuery.trim().removePrefix("@").lowercase()}.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = MaterialTheme.colorScheme.surface,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        UserAvatar(
                                            photoUrl = user.photoUrl,
                                            displayName = user.displayName,
                                            size = 52.dp,
                                            online = user.online
                                        )
                                        Spacer(Modifier.width(12.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(user.displayName, style = MaterialTheme.typography.titleMedium)
                                            Text("@${user.username}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                                            if (user.bio.isNotBlank()) {
                                                Text(user.bio, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                        }
                                    }
                                    if (user.userId != me.userId) {
                                        Spacer(Modifier.height(12.dp))
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Button(
                                                onClick = {
                                                    scope.launch {
                                                        viewModel.chatRepository.openOrCreateChat(me, user)
                                                            .onSuccess { cid -> onOpenChat(cid) }
                                                            .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Failed") }
                                                    }
                                                },
                                                modifier = Modifier.weight(1f).testTag("message_now_button")
                                            ) {
                                                Icon(Icons.AutoMirrored.Rounded.Chat, contentDescription = null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(6.dp))
                                                Text("Message Now")
                                            }
                                            OutlinedButton(onClick = {
                                                scope.launch {
                                                    viewModel.userRepository.blockUser(user)
                                                        .onSuccess { viewModel.notifyUser("Blocked @${user.username}") }
                                                }
                                            }) {
                                                Icon(Icons.Rounded.Block, contentDescription = "Block", modifier = Modifier.size(16.dp))
                                            }
                                            OutlinedButton(onClick = { reportTarget = user }) {
                                                Icon(Icons.Rounded.Flag, contentDescription = "Report", modifier = Modifier.size(16.dp))
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Global Search across Chats, Groups, Channels, Communities
        item {
            OutlinedTextField(
                value = globalQuery,
                onValueChange = { globalQuery = it },
                label = { Text("Global Search (Chats, Groups, Channels, Communities)") },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )
        }

        val gq = globalQuery.trim().lowercase()
        val matchedChats = ((chatsState as? UiState.Success)?.data ?: emptyList()).filter { c ->
            val oUid = c.memberUids.firstOrNull { it != me.userId } ?: ""
            val oName = c.memberNames[oUid] ?: ""
            gq.isNotBlank() && (oName.lowercase().contains(gq) || c.lastMessageText.lowercase().contains(gq))
        }
        val matchedGroups = ((groupsState as? UiState.Success)?.data ?: emptyList()).filter { g ->
            gq.isNotBlank() && (g.name.lowercase().contains(gq) || g.description.lowercase().contains(gq))
        }
        val matchedChannels = publicChannels.filter { ch ->
            gq.isNotBlank() && (ch.name.lowercase().contains(gq) || ch.handle.lowercase().contains(gq))
        }

        if (gq.isNotBlank() && matchedChats.isEmpty() && matchedGroups.isEmpty() && matchedChannels.isEmpty() && publicCommunities.none { it.name.lowercase().contains(gq) }) {
            item {
                EmptyStateView(
                    icon = Icons.Rounded.Search,
                    title = "No matches found",
                    subtitle = "Try another keyword or search a user above by exact @username."
                )
            }
        } else if (gq.isNotBlank()) {
            items(matchedChats, key = { "g_chat_${it.id}" }) { chat ->
                val oUid = chat.memberUids.firstOrNull { it != me.userId } ?: ""
                ListResultCard(
                    title = chat.memberNames[oUid] ?: "Chat",
                    subtitle = "Chat · ${chat.lastMessageText}",
                    icon = Icons.AutoMirrored.Rounded.Chat,
                    onClick = { onOpenChat(chat.id) }
                )
            }
            items(matchedGroups, key = { "g_grp_${it.id}" }) { grp ->
                ListResultCard(
                    title = grp.name,
                    subtitle = "Group · ${grp.memberCount} members",
                    icon = Icons.Rounded.Groups,
                    onClick = { onOpenGroup(grp.id) }
                )
            }
            items(matchedChannels, key = { "g_ch_${it.id}" }) { ch ->
                ListResultCard(
                    title = ch.name,
                    subtitle = "Channel · @${ch.handle}",
                    icon = Icons.Rounded.Campaign,
                    onClick = { onOpenChannel(ch.id) }
                )
            }
        }

        // Honest Calls capability card (per requirements: only implement real calling if a calling backend is configured)
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f))
            ) {
                Row(modifier = Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Call, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text("Voice & Video Calling", style = MaterialTheme.typography.titleSmall)
                        Text(
                            "WebRTC / TURN signaling server is not configured on this project. Real-time text, photos, documents, groups, channels, and statuses are active.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
    }

    reportTarget?.let { target ->
        var reason by remember { mutableStateOf("Spam or abuse") }
        AlertDialog(
            onDismissRequest = { reportTarget = null },
            title = { Text("Report @${target.username}") },
            text = {
                OutlinedTextField(
                    value = reason,
                    onValueChange = { reason = it },
                    label = { Text("Reason") },
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        viewModel.userRepository.submitReport(target.userId, "user", reason, "User search report")
                            .onSuccess { viewModel.notifyUser("Report submitted") }
                    }
                    reportTarget = null
                }) { Text("Report") }
            },
            dismissButton = { TextButton(onClick = { reportTarget = null }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun ListResultCard(
    title: String,
    subtitle: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
    ) {
        Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.width(12.dp))
            Column {
                Text(title, fontWeight = FontWeight.SemiBold)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
