package com.example.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.Channel
import com.example.data.ImageUtils
import com.example.data.TimeFormatter
import com.example.data.UserProfile
import com.example.ui.MainViewModel
import com.example.ui.components.EmptyStateView
import com.example.ui.components.LoadingStateView
import com.example.ui.components.SmartMediaImage
import kotlinx.coroutines.launch

@Composable
fun ChannelsScreen(
    viewModel: MainViewModel,
    me: UserProfile,
    onOpenChannel: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val publicChannels by viewModel.publicChannels.collectAsStateWithLifecycle()
    val followedChannels by viewModel.followedChannels.collectAsStateWithLifecycle()
    var search by remember { mutableStateOf("") }
    var showCreateDialog by remember { mutableStateOf(false) }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showCreateDialog = true },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier.testTag("create_channel_fab")
            ) {
                Icon(Icons.Rounded.Add, contentDescription = "Create channel")
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                placeholder = { Text("Search channels by name or @handle...") },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                singleLine = true,
                shape = RoundedCornerShape(24.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
            )

            val q = search.trim().lowercase()
            val myFollowed = followedChannels.filter {
                q.isEmpty() || it.name.lowercase().contains(q) || it.handle.lowercase().contains(q)
            }
            val discover = publicChannels.filter { ch ->
                (q.isEmpty() || ch.name.lowercase().contains(q) || ch.handle.lowercase().contains(q))
            }

            if (myFollowed.isEmpty() && discover.isEmpty()) {
                EmptyStateView(
                    icon = Icons.Rounded.Campaign,
                    title = "No channels yet",
                    subtitle = "Create a public or private broadcast channel to share updates with followers.",
                    actionLabel = "Create Channel",
                    onAction = { showCreateDialog = true }
                )
            } else {
                LazyColumn(contentPadding = PaddingValues(bottom = 96.dp)) {
                    if (myFollowed.isNotEmpty()) {
                        item {
                            Text(
                                text = "FOLLOWING (${myFollowed.size})",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                            )
                        }
                        items(myFollowed, key = { "followed_${it.id}" }) { ch ->
                            ChannelRowCard(
                                channel = ch,
                                isFollowing = true,
                                onOpen = { onOpenChannel(ch.id) },
                                onToggleFollow = { scope.launch { viewModel.socialRepository.toggleFollowChannel(ch) } }
                            )
                        }
                    }
                    item {
                        Text(
                            text = "DISCOVER CHANNELS",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)
                        )
                    }
                    items(discover, key = { "public_${it.id}" }) { ch ->
                        val isFollowing = me.userId in ch.followerUids
                        ChannelRowCard(
                            channel = ch,
                            isFollowing = isFollowing,
                            onOpen = { onOpenChannel(ch.id) },
                            onToggleFollow = { scope.launch { viewModel.socialRepository.toggleFollowChannel(ch) } }
                        )
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        var name by remember { mutableStateOf("") }
        var handle by remember { mutableStateOf("") }
        var desc by remember { mutableStateOf("") }
        var isPrivate by remember { mutableStateOf(false) }
        var allowFollowerPosts by remember { mutableStateOf(false) }
        var error by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { showCreateDialog = false },
            title = { Text("Create Channel") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Channel Name") }, singleLine = true)
                    OutlinedTextField(value = handle, onValueChange = { handle = it }, label = { Text("Handle (e.g. tech_daily)") }, singleLine = true)
                    OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, maxLines = 3)
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Private channel")
                        Switch(checked = isPrivate, onCheckedChange = { isPrivate = it })
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Allow followers to post")
                        Switch(checked = allowFollowerPosts, onCheckedChange = { allowFollowerPosts = it })
                    }
                    if (error != null) Text(error!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        viewModel.socialRepository.createChannel(
                            name = name,
                            handle = handle,
                            description = desc,
                            visibility = if (isPrivate) "private" else "public",
                            allowFollowerPosts = allowFollowerPosts
                        ).onSuccess { cid ->
                            showCreateDialog = false
                            onOpenChannel(cid)
                        }.onFailure { error = it.localizedMessage ?: "Failed" }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreateDialog = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun ChannelRowCard(
    channel: Channel,
    isFollowing: Boolean,
    onOpen: () -> Unit,
    onToggleFollow: () -> Unit
) {
    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 5.dp)
            .clickable(onClick = onOpen)
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                shape = CircleShape,
                color = MaterialTheme.colorScheme.primaryContainer,
                modifier = Modifier.size(48.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        if (channel.visibility == "private") Icons.Rounded.Lock else Icons.Rounded.Public,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onPrimaryContainer
                    )
                }
            }
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(channel.name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("@${channel.handle} · ${channel.followerCount} followers", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (isFollowing) {
                OutlinedButton(onClick = onToggleFollow, shape = RoundedCornerShape(12.dp)) {
                    Text("Following")
                }
            } else {
                Button(onClick = onToggleFollow, shape = RoundedCornerShape(12.dp)) {
                    Text("Follow")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChannelDetailScreen(
    channelId: String,
    viewModel: MainViewModel,
    me: UserProfile,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val channel by viewModel.observeChannel(channelId).collectAsStateWithLifecycle(initialValue = null)

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                title = {
                    Column {
                        Text(channel?.name ?: "Channel", style = MaterialTheme.typography.titleMedium, maxLines = 1)
                        Text(
                            text = "@${channel?.handle ?: ""} · ${channel?.followerCount ?: 0} followers",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                actions = {
                    val ch = channel
                    if (ch != null) {
                        val following = me.userId in ch.followerUids
                        TextButton(onClick = { scope.launch { viewModel.socialRepository.toggleFollowChannel(ch) } }) {
                            Text(if (following) "Unfollow" else "Follow")
                        }
                    }
                }
            )
        }
    ) { innerPadding ->
        val ch = channel
        if (ch == null) {
            LoadingStateView("Loading channel...", modifier = Modifier.padding(innerPadding))
            return@Scaffold
        }

        val posts by viewModel.observeChannelPosts(ch).collectAsStateWithLifecycle(initialValue = emptyList())
        val canBroadcast = me.userId in ch.adminUids || ch.allowFollowerPosts
        var postText by remember { mutableStateOf("") }

        val photoPicker = rememberLauncherForActivityResult(
            contract = ActivityResultContracts.PickVisualMedia()
        ) { uri ->
            if (uri != null) {
                scope.launch {
                    ImageUtils.encodeUriToDataUri(context, uri, maxDimension = 720, maxBytes = 180_000)
                        .onSuccess { encoded ->
                            viewModel.socialRepository.publishChannelPost(ch, me.displayName, "image", postText, encoded)
                                .onSuccess { postText = "" }
                        }
                }
            }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .imePadding()
        ) {
            if (posts.isEmpty()) {
                Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    EmptyStateView(
                        icon = Icons.Rounded.Campaign,
                        title = "No broadcasts yet",
                        subtitle = if (canBroadcast) "Publish your first announcement or photo post below." else "Channel admins haven't posted yet."
                    )
                }
            } else {
                LazyColumn(
                    contentPadding = PaddingValues(14.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    items(posts, key = { it.id }) { post ->
                        Card(
                            shape = RoundedCornerShape(18.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(post.authorName, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(TimeFormatter.formatRelative(post.createdAt), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        if (post.authorId == me.userId) {
                                            IconButton(
                                                onClick = { scope.launch { viewModel.socialRepository.deleteChannelPost(post.id) } },
                                                modifier = Modifier.size(32.dp)
                                            ) {
                                                Icon(Icons.Rounded.Delete, contentDescription = "Delete post", modifier = Modifier.size(16.dp))
                                            }
                                        }
                                    }
                                }
                                if (post.type == "image" && post.mediaUrl.isNotBlank()) {
                                    Spacer(Modifier.height(8.dp))
                                    SmartMediaImage(
                                        mediaUrl = post.mediaUrl,
                                        contentDescription = "Broadcast photo",
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(210.dp)
                                            .clip(RoundedCornerShape(12.dp))
                                    )
                                }
                                if (post.text.isNotBlank()) {
                                    Spacer(Modifier.height(8.dp))
                                    Text(post.text, style = MaterialTheme.typography.bodyLarge)
                                }
                                Spacer(Modifier.height(10.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        listOf("👍", "❤️", "🔥", "🎉").forEach { emoji ->
                                            val count = post.reactions.values.count { it == emoji }
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = if (post.reactions[me.userId] == emoji) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                                                modifier = Modifier.clickable {
                                                    scope.launch { viewModel.socialRepository.reactToChannelPost(post, emoji) }
                                                }
                                            ) {
                                                Text(
                                                    text = if (count > 0) "$emoji $count" else emoji,
                                                    style = MaterialTheme.typography.labelMedium,
                                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                                )
                                            }
                                        }
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Rounded.Visibility, contentDescription = "Views", modifier = Modifier.size(15.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Spacer(Modifier.width(4.dp))
                                        Text(post.viewCount.toString(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            if (canBroadcast) {
                Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 3.dp, modifier = Modifier.fillMaxWidth().navigationBarsPadding()) {
                    Row(modifier = Modifier.padding(8.dp), verticalAlignment = Alignment.Bottom) {
                        OutlinedTextField(
                            value = postText,
                            onValueChange = { postText = it },
                            placeholder = { Text("Broadcast an update...") },
                            maxLines = 4,
                            shape = RoundedCornerShape(24.dp),
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(onClick = { photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }) {
                            Icon(Icons.Rounded.Image, contentDescription = "Attach photo")
                        }
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(48.dp).clickable {
                                scope.launch {
                                    viewModel.socialRepository.publishChannelPost(ch, me.displayName, "text", postText)
                                        .onSuccess { postText = "" }
                                        .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Post failed") }
                                }
                            }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = "Publish", tint = MaterialTheme.colorScheme.onPrimary)
                            }
                        }
                    }
                }
            } else {
                Surface(color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth().navigationBarsPadding()) {
                    Text(
                        text = "Broadcast-only channel · Only channel admins can publish.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(14.dp)
                    )
                }
            }
        }
    }
}
